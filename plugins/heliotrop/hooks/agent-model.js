// PreToolUse (Agent tool): applies the contract's `agent-model:` override to a call that starts an engine agent
// (`heliotrop:<name>`) without a `model`, so the orchestrator never has to pass it. An explicit `model` in the call
// always wins. Only in projects with a contract; with no override for the agent, no contract or an invalid line the
// call goes through unchanged. Never blocks the call: always exit 0.
// The output carries `updatedInput` (the whole input, which replaces the original) and no `permissionDecision`, so the
// normal permission flow still decides whether the call runs.
'use strict';
const c = require('./common');

const PREFIX = 'heliotrop:';

function run(input) {
  const toolInput = input.tool_input;
  if (!toolInput || typeof toolInput !== 'object') return;
  const type = String(toolInput.subagent_type || '');
  if (!type.startsWith(PREFIX)) return;
  if (toolInput.model) return;
  const projectDir = c.findProjectDir(c.startDir(input));
  if (!projectDir) return;
  const model = c.readAgentModel(c.readContract(projectDir), type.slice(PREFIX.length));
  if (!model) return;
  const out = {
    hookSpecificOutput: { hookEventName: 'PreToolUse', updatedInput: Object.assign({}, toolInput, { model }) },
  };
  process.stdout.write(JSON.stringify(out));
}

let raw = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => { raw += chunk; });
process.stdin.on('end', () => {
  try { run(JSON.parse(raw.replace(/^﻿/, '') || '{}') || {}); } catch (e) { /* never fail the call */ }
  process.exit(0);
});
process.stdin.on('error', () => process.exit(0));
