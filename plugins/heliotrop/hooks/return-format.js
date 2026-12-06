// SubagentStop: holds an engine agent's return to the fixed format of the helio-protocol skill (Return item): every
// field present and the whole return within the line and character limits in common.js. When it is not, the agent
// is sent back once to fix it; a second stop always passes (stop_hook_active), so an agent never loops. Only in
// projects with a contract and only for the engine's own agents; elsewhere silent. Never fails the call: exit 0.
'use strict';
const fs = require('fs');
const path = require('path');
const c = require('./common');

const TAIL_BYTES = 1024 * 1024;

function isEngineAgent(type) {
  const m = String(type || '').match(/^(?:heliotrop:)?([a-z-]+)$/);
  return !!m && c.ENGINE_AGENTS.includes(m[1]);
}

function textOf(message) {
  const content = message && message.content;
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  return content.filter((b) => b && b.type === 'text').map((b) => b.text || '').join('\n');
}

// The subagent's final text: given by Claude Code, else the last assistant text in its own transcript.
function lastReturn(input) {
  if (typeof input.last_assistant_message === 'string') return input.last_assistant_message;
  let file = input.agent_transcript_path;
  if (!file && input.transcript_path && input.agent_id) {
    const id = input.session_id || path.basename(input.transcript_path, '.jsonl');
    file = path.join(path.dirname(input.transcript_path), id, 'subagents', `agent-${input.agent_id}.jsonl`);
  }
  if (!file || !fs.existsSync(file)) return null;
  const fd = fs.openSync(file, 'r');
  let text;
  try {
    const size = fs.fstatSync(fd).size;
    const len = Math.min(size, TAIL_BYTES);
    const buf = Buffer.alloc(len);
    fs.readSync(fd, buf, 0, len, size - len);
    text = buf.toString('utf8');
  } finally {
    fs.closeSync(fd);
  }
  const lines = text.split('\n');
  for (let i = lines.length - 1; i >= 0; i--) {
    if (!lines[i].includes('"assistant"')) continue;
    let entry;
    try { entry = JSON.parse(lines[i]); } catch (e) { continue; }
    if (!entry || entry.type !== 'assistant') continue;
    const t = textOf(entry.message);
    if (t.trim()) return t;
  }
  return null;
}

// The problems of a return, each as a short phrase; empty when it fits the format.
function problems(text) {
  const out = [];
  const body = text.trim().replace(/^```[^\n]*\n|\n```$/g, '');
  const lines = body.split('\n').filter((l) => l.trim());
  if (lines.length > c.RETURN_MAX_LINES) out.push(`${lines.length} lines (max ${c.RETURN_MAX_LINES})`);
  if (body.length > c.RETURN_MAX_CHARS) out.push(`${body.length} characters (max ${c.RETURN_MAX_CHARS})`);
  const missing = c.RETURN_FIELDS.filter((f) => !new RegExp(`^\\s*[*_]*${f}[*_]*:`, 'mi').test(body));
  if (missing.length) out.push(`missing fields: ${missing.join(', ')} (write "none" when empty)`);
  return out;
}

function run(input) {
  if (input.stop_hook_active) return;
  if (!isEngineAgent(input.agent_type)) return;
  if (!c.findProjectDir(c.startDir(input))) return;
  const text = lastReturn(input);
  if (text === null) return;
  const found = problems(text);
  if (!found.length) return;
  process.stdout.write(JSON.stringify({
    decision: 'block',
    reason: `Return format (helio-protocol, Return): ${found.join('; ')}. Return again in the fixed skeleton, every ` +
      'field present, within the limit; move file lists, path:line citations, technical detail and process ' +
      'narration into the Details document and keep only what the orchestrator decides on.',
  }));
}

let raw = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (d) => { raw += d; });
process.stdin.on('end', () => {
  try { run(JSON.parse(raw.replace(/^﻿/, '') || '{}')); } catch (e) { /* never fail the call */ }
  process.exit(0);
});
process.stdin.on('error', () => process.exit(0));
