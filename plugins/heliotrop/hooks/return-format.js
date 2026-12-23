// Holds an engine agent's return to the fixed format of the helio-protocol skill (Return item): every field present and
// the whole return not grossly long (limit in common.js). The one-line `Status: waiting` of an agent that waits for its
// own background command passes at a stop, but not as a hand-back, which would end the run and use up its one report.
// Only in projects with a contract and only for the engine's own agents; elsewhere silent. No correction repeats without
// end, and length is held against an agent once. Never fails the call: exit 0.
// - PreToolUse (SubagentHandback, the tool that delivers a report in auto mode): denies a malformed report before it
//   reaches the caller.
// - SubagentStop: judges the final text of an agent that did not use that tool. With a delivered handback in the
//   transcript the final text is not the report. With an undelivered one the agent is told to hand back again, because
//   its final text may never reach the caller.
'use strict';
const fs = require('fs');
const path = require('path');
const c = require('./common');

const HANDBACK = 'SubagentHandback';

function isEngineAgent(type) {
  const m = String(type || '').match(/^(?:heliotrop:)?([a-z-]+)$/);
  return !!m && c.ENGINE_AGENTS.includes(m[1]);
}

function blocksOf(message) {
  const content = message && message.content;
  if (typeof content === 'string') return [{ type: 'text', text: content }];
  return Array.isArray(content) ? content.filter(Boolean) : [];
}

// Ids of the calls whose results in this record are failures. A refused handback may say so only in its text.
function failedCalls(line) {
  if (!line.includes('"tool_result"') || !/"is_error":true|success\\*":\s*false/.test(line)) return [];
  let entry;
  try { entry = JSON.parse(line); } catch (e) { return []; }
  return blocksOf(entry && entry.message)
    .filter((b) => b.type === 'tool_result' &&
      (b.is_error === true || /success\\*":\s*false/.test(JSON.stringify(b.content || ''))))
    .map((b) => b.tool_use_id);
}

// The agent's own transcript: { handback, text }. `handback` is '' without a call of the handback tool, else 'delivered'
// or 'undelivered' for the last one; `text` is the last text, null when not read or absent.
function readTranscript(input) {
  const out = { handback: '', text: null };
  let file = input.agent_transcript_path;
  if (!file && input.transcript_path && input.agent_id) {
    const id = input.session_id || path.basename(input.transcript_path, '.jsonl');
    file = path.join(path.dirname(input.transcript_path), id, 'subagents', `agent-${input.agent_id}.jsonl`);
  }
  if (!file || !fs.existsSync(file)) return out;
  const failed = new Set();
  const lines = fs.readFileSync(file, 'utf8').split('\n');
  for (let i = lines.length - 1; i >= 0; i--) {
    for (const id of failedCalls(lines[i])) failed.add(id);
    if (!lines[i].includes('"assistant"')) continue;
    if (out.text !== null && !lines[i].includes(HANDBACK)) continue;
    let entry;
    try { entry = JSON.parse(lines[i]); } catch (e) { continue; }
    if (!entry || entry.type !== 'assistant') continue;
    const blocks = blocksOf(entry.message);
    const call = blocks.find((b) => b.type === 'tool_use' && b.name === HANDBACK);
    if (call) return { handback: failed.has(call.id) ? 'undelivered' : 'delivered', text: null };
    const text = blocks.filter((b) => b.type === 'text').map((b) => b.text || '').join('\n');
    if (out.text === null && text.trim()) out.text = text;
  }
  return out;
}

// Records that this kind of correction was used for an agent. False when it was already used or cannot be recorded:
// without the record every further attempt would be stopped too.
function useCorrection(kind, agentId) {
  if (!agentId || /[\\/]/.test(agentId)) return false;
  try {
    fs.mkdirSync(c.STATE_DIR, { recursive: true });
    fs.writeFileSync(path.join(c.STATE_DIR, `${kind}-${agentId}.json`), '{"corrected":true}', { flag: 'wx' });
    return true;
  } catch (e) { return false; }
}

// The return's fault, leaving length out once it has been held against this agent.
function judge(text, agentId) {
  const reason = c.returnReason(text);
  const rest = c.returnReason(text, false);
  return reason === rest || useCorrection('length', agentId) ? reason : rest;
}

function deny(reason) {
  return {
    hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: reason },
  };
}

function beforeHandback(input) {
  const message = input.tool_input && input.tool_input.message;
  if (input.tool_name !== HANDBACK || typeof message !== 'string') return null;
  if (c.isWaiting(message)) {
    return !useCorrection('waiting', input.agent_id) ? null : deny('A waiting line is not a report, and a hand-back ' +
      `ends your run: end your turn with that line as plain text, and call ${HANDBACK} once, with the full return, ` +
      'when the command has finished.');
  }
  const reason = judge(message, input.agent_id);
  if (!reason || !useCorrection('return', input.agent_id)) return null;
  return deny(`${reason} This report was not delivered: call ${HANDBACK} again.`);
}

function atStop(input) {
  // Before the hand-back check: a refused waiting hand-back leaves an undelivered one in the transcript.
  if (input.stop_hook_active || c.isWaiting(input.last_assistant_message)) return null;
  const { handback, text } = readTranscript(input);
  if (handback === 'delivered') return null;
  if (handback === 'undelivered') {
    // The host may run this hook during the repeated handback, before that call is in the transcript, so its own record
    // limits this to one block.
    if (!useCorrection('undelivered', input.agent_id)) return null;
    return { decision: 'block', reason: `Your report was not delivered: call ${HANDBACK} again with the corrected report.` };
  }
  const last = typeof input.last_assistant_message === 'string' ? input.last_assistant_message : text;
  const reason = !last || !last.trim() ? '' : judge(last, input.agent_id);
  return reason ? { decision: 'block', reason: `${reason} ${c.WAITING_HINT}` } : null;
}

function run(input) {
  if (!isEngineAgent(input.agent_type)) return;
  if (!c.findProjectDir(c.startDir(input))) return;
  const out = input.hook_event_name === 'PreToolUse' ? beforeHandback(input) : atStop(input);
  if (out) process.stdout.write(JSON.stringify(out));
}

let raw = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (d) => { raw += d; });
process.stdin.on('end', () => {
  try { run(JSON.parse(raw.replace(/^\uFEFF/, '') || '{}')); } catch (e) { /* never fail the call */ }
  process.exit(0);
});
process.stdin.on('error', () => process.exit(0));
