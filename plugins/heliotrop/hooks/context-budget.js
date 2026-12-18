// PostToolUse (every tool): context notices, each level said once. Only in projects with a contract
// (including a supported legacy path); elsewhere silent.
// - Subagent: tells it when its context nears and passes the subagent budget (`context-budget:` in the contract),
//   so it wraps up and returns `partial` instead of growing past it (helio-protocol skill, Budget item). The budget
//   may differ per model: the model id comes from the subagent's transcript, i.e. the model it actually runs on
//   (including one set by the contract's `agent-model:` through the agent-model hook).
// - Main thread: notices at the `main-context:` points of the contract, then every further reminder step (the
//   orchestrator's `## Core rules` say what to do).
// The notices give the numbers and point to those rules. The numbers are in common.js. Never fails the call: always
// exit 0.
'use strict';
const fs = require('fs');
const path = require('path');
const c = require('./common');

const { STATE_DIR } = c;
const TAIL_BYTES = [256 * 1024, 4 * 1024 * 1024]; // a larger tail only when the small one holds no usage entry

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
  const turn = lastTurn(transcript, !isAgent);
  if (!turn) return;

  const name = path.basename(transcript, '.jsonl');
  const id = isAgent ? name : `main-${input.session_id || name}`;
  if (/[\\/]/.test(id)) return;
  const file = path.join(STATE_DIR, `${id}.json`);
  const state = readState(file);
  const sent = typeof state.level === 'number' ? state.level : -1;
  const message = c.contextNotice(c.readContract(projectDir), tokensOf(turn.usage), isAgent, turn.model, sent);
  if (!message) return;
  writeState(file, { level: message.level });
  emit(message.context, message.user);
}

let raw = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (c) => { raw += c; });
process.stdin.on('end', () => {
  try { run(JSON.parse(raw.replace(/^﻿/, '') || '{}')); } catch (e) { /* never fail the call */ }
  process.exit(0);
});
process.stdin.on('error', () => process.exit(0));
