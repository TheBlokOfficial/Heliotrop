// PostToolUse (every tool): context notices. Only in projects with a contract (including a supported legacy path);
// elsewhere silent. The numbers and texts are in common.js. Never fails the call: always exit 0.
// - Subagent: a note at half and at three quarters of the backstop (`context-budget:` in the contract), then a notice
//   at the backstop and every further step. The first of those asks for an estimate of what is left, a later one ends
//   the work with `partial`. The backstop may differ per model: the model id comes from the subagent's transcript, i.e.
//   the model it actually runs on.
// - Main thread: one notice at the `main-context:` point. Its text depends on how long the user has been silent, and a
//   session told while the user was present is told once more if the user later goes silent.
'use strict';
const fs = require('fs');
const path = require('path');
const c = require('./common');

const { STATE_DIR } = c;
const TAIL_BYTES = [256 * 1024, 4 * 1024 * 1024]; // a larger tail only when the small one holds no usage entry
const USER_CHUNK = 1024 * 1024;
const USER_SEARCH_MAX = 64 * 1024 * 1024; // beyond this the time of the user's last message counts as unknown
// Text the host writes as a user record, for records without an `origin`.
const HOST_TEXT = new RegExp('^\\s*(?:<(?:system-reminder|task-notification|agent-message|local-command-|user-prompt-submit-hook)' +
  '|\\[Request interrupted|Another Claude session sent a message|Stop hook feedback|This session is being continued)');

function readTail(file, bytes) {
  const fd = fs.openSync(file, 'r');
  try {
    const size = fs.fstatSync(fd).size;
    const len = Math.min(size, bytes);
    const buf = Buffer.alloc(len);
    fs.readSync(fd, buf, 0, len, size - len);
    return { text: buf.toString('utf8'), whole: len === size };
  } finally {
    fs.closeSync(fd);
  }
}

// Message (usage and model id) of the last assistant turn, i.e. the context as the model saw it. The main thread skips
// sidechain entries.
function lastTurn(file, skipSidechain) {
  for (const bytes of TAIL_BYTES) {
    const tail = readTail(file, bytes);
    const lines = tail.text.split('\n');
    for (let i = lines.length - 1; i >= 0; i--) {
      if (!lines[i].includes('"usage"')) continue;
      let entry;
      try { entry = JSON.parse(lines[i]); } catch (e) { continue; }
      if (!entry || entry.type !== 'assistant' || !entry.message || !entry.message.usage) continue;
      if (skipSidechain && entry.isSidechain === true) continue;
      return entry.message;
    }
    if (tail.whole) break;
  }
  return null;
}

function tokensOf(u) {
  return u ? (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0) : 0;
}

function isAgentTranscript(p) {
  return /^agent-.*\.jsonl$/.test(path.basename(p || ''));
}

// The subagent's own transcript: the one passed, or the one named by agent_id. Null when not found.
function subagentTranscript(input) {
  if (!input.transcript_path) return null;
  if (isAgentTranscript(input.transcript_path)) {
    return fs.existsSync(input.transcript_path) ? input.transcript_path : null;
  }
  const id = input.session_id || path.basename(input.transcript_path, '.jsonl');
  const f = path.join(path.dirname(input.transcript_path), id, 'subagents', `agent-${input.agent_id}.jsonl`);
  return fs.existsSync(f) ? f : null;
}

// Result text of a call the user answered in the permission dialog. Anchored, so a file that quotes it does not count.
const DIALOG_TEXT = /^(?:The user doesn't want to proceed with this tool use[\s\S]*the user said:|User has approved your plan)/;

function resultText(block) {
  if (typeof block.content === 'string') return block.content;
  return Array.isArray(block.content) ? block.content.map((b) => (b && b.text) || '').join('\n') : '';
}

function fromUser(origin, content) {
  if (origin) return origin.kind === 'human';
  const blocks = typeof content === 'string' ? [{ type: 'text', text: content }] : Array.isArray(content) ? content : [];
  const text = blocks.filter((b) => b && b.type === 'text').map((b) => b.text || '').join('\n');
  if (!text.trim()) return blocks.some((b) => b && b.type === 'image');
  const own = text.replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, '').trim(); // the host may put one before the words
  return own !== '' && !HOST_TEXT.test(own);
}

// Whether a transcript record is something the user did: a typed message or command, a prompt queued while the agent
// worked, an answer to a question, an approved plan or a refusal with a comment. A question that timed out says the
// user is away (the host marks it with `afkTimeoutMs`). Other tool results, hook text, task notifications, messages of other agents,
// summaries and meta records also have the type `user` or `queued_command`.
function isUserRecord(entry) {
  if (!entry || entry.isSidechain === true || entry.isMeta || entry.isCompactSummary) return false;
  const queued = entry.attachment;
  if (entry.type === 'attachment') {
    return !!queued && queued.type === 'queued_command' && queued.commandMode === 'prompt' && !queued.isMeta &&
      fromUser(queued.origin, queued.prompt);
  }
  if (entry.type !== 'user' || !entry.message) return false;
  const content = entry.message.content;
  if (Array.isArray(content) && content.some((b) => b && b.type === 'tool_result')) {
    const r = entry.toolUseResult;
    if (r && r.questions && r.answers) return r.afkTimeoutMs === undefined;
    return content.some((b) => b && b.type === 'tool_result' && DIALOG_TEXT.test(resultText(b)));
  }
  return fromUser(entry.origin, content);
}

// Time of the user's last record in ms, searched from the end of the transcript; null when not found or undated.
function lastUserTime(file) {
  const fd = fs.openSync(file, 'r');
  try {
    let end = fs.fstatSync(fd).size;
    const floor = Math.max(0, end - USER_SEARCH_MAX);
    let rest = Buffer.alloc(0); // the end of a line that starts in an earlier chunk
    while (end > floor) {
      const start = Math.max(floor, end - USER_CHUNK);
      const chunk = Buffer.alloc(end - start);
      fs.readSync(fd, chunk, 0, chunk.length, start);
      const block = Buffer.concat([chunk, rest]);
      end = start;
      const cut = start > 0 ? block.indexOf(10) : -1;
      if (start > 0 && cut < 0) { rest = block; continue; }
      rest = block.subarray(0, Math.max(cut, 0));
      const lines = block.toString('utf8', cut + 1).split('\n');
      for (let i = lines.length - 1; i >= 0; i--) {
        const line = lines[i];
        if (!line.includes('"user"') && !line.includes('"queued_command"')) continue;
        if (line.includes('"type":"tool_result"') && !line.includes('"answers"') &&
          !line.includes('the user said:') && !line.includes('User has approved your plan')) continue;
        let entry;
        try { entry = JSON.parse(line); } catch (e) { continue; }
        if (!isUserRecord(entry)) continue;
        const time = Date.parse(entry.timestamp);
        return Number.isNaN(time) ? null : time;
      }
    }
    return null;
  } finally {
    fs.closeSync(fd);
  }
}

function readState(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')) || {}; } catch (e) { return {}; }
}

function writeState(file, state) {
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(state));
  } catch (e) { /* a repeated notice is harmless */ }
}

function emit(model, user) {
  const out = { hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext: model } };
  if (user) out.systemMessage = user;
  process.stdout.write(JSON.stringify(out));
}

function run(input) {
  const projectDir = c.findProjectDir(c.startDir(input));
  if (!projectDir) return;
  const isAgent = !!input.agent_id || isAgentTranscript(input.transcript_path);
  const transcript = isAgent ? subagentTranscript(input) : input.transcript_path;
  if (!transcript || !fs.existsSync(transcript)) return;

  const name = path.basename(transcript, '.jsonl');
  const id = isAgent ? name : `main-${input.session_id || name}`;
  if (/[\\/]/.test(id)) return;
  const file = path.join(STATE_DIR, `${id}.json`);
  const state = readState(file);
  const now = Date.now();
  // Never more than one period ahead: a time further off was written under a wrong clock.
  if (state.recheckAt > now && state.recheckAt - now <= c.USER_SILENT_MS) return;
  const turn = lastTurn(transcript, !isAgent);
  if (!turn) return;

  const sent = typeof state.level === 'number' ? state.level : -1;
  // A user present now cannot have been silent long enough before recheckAt, so no call until then searches again.
  let recheckAt = 0;
  const silentMs = () => {
    const at = lastUserTime(transcript);
    recheckAt = (at === null ? now : Math.min(at, now)) + c.USER_SILENT_MS;
    return at === null ? null : Math.max(0, now - at);
  };
  const message = c.contextNotice(c.readContract(projectDir), tokensOf(turn.usage), isAgent, turn.model, sent, silentMs);
  if (!message && !recheckAt) return;
  const level = message ? message.level : sent;
  writeState(file, level === 0 && recheckAt ? { level, recheckAt } : { level });
  if (message) emit(message.context, message.user);
}

let raw = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (c) => { raw += c; });
process.stdin.on('end', () => {
  try { run(JSON.parse(raw.replace(/^﻿/, '') || '{}')); } catch (e) { /* never fail the call */ }
  process.exit(0);
});
process.stdin.on('error', () => process.exit(0));
