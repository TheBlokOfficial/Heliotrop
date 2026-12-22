// PreToolUse (Agent tool): denies a call that starts an engine agent (`heliotrop:<name>`) without a `model` while the
// contract's `agent-model:` sets one for that agent; the reason names the model to pass. An explicit `model` in the
// call always wins. Only in projects with a contract; with no override for the agent, an invalid line or a
// model the Agent tool does not take, the call goes through. Always exit 0.
// The hook denies instead of adding the model itself, because auto mode refuses a call whose input a hook changed.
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
  const model = c.readCallModel(c.readContract(projectDir), type.slice(PREFIX.length));
  if (!model) return;
  const out = {
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      permissionDecision: 'deny',
      permissionDecisionReason: `The project contract (\`agent-model:\`) sets the model of ${type}. Make the same call ` +
        `again with \`model: ${model}\`.`,
    },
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
