'use strict';
const path = require('path');
const c = require('./common');
const { runOnEdit } = require('./on-edit');
const state = require('./codex-session');
const agents = require('./codex-agents');

function output(event, context, user) {
  const result = {};
  if (context) result.hookSpecificOutput = { hookEventName: event, additionalContext: context };
  if (user) result.systemMessage = user;
  if (context || user) return result;
}

function startup(input, project, contract) {
  const root = path.resolve(__dirname, '..');
  const start = c.startup(input.cwd, root, '$helio-init');
  if (!start) return;
  if (project) {
    try {
      state.session(input, project, () => {});
    } catch {
      start.user += '\nHeliotrop could not initialize context and report tracking.';
    }
    // Put the routing note first: the host may cut the end of an over-long startup context.
    const table = agents.tiers(root);
    let note = 'Codex: spawn each engine role (' + c.ENGINE_AGENTS.join(', ') + ') as agent_type heliotrop-<role>-<tier> ' +
      'with a self-contained brief, WITHOUT forking the conversation history (a full fork rejects agent_type ' +
      'and uses the parent model). Never pass a model parameter. Start the brief with HELIOTROP_ROLE=<role> on its own line ' +
      'and tell it to read ' + path.join(root, 'roles', '<role>.md') + ' and ' +
      path.join(root, 'skills', 'helio-protocol', 'SKILL.md') + '. ' +
      'Check the report yourself if automatic validation is unavailable. At most one correction in total, ' +
      'including any hook correction. Context notices need measured, attributable input; never estimate from ' +
      'cumulative usage.\n';
    try {
      const sync = agents.sync(root, state.home);
      if (sync.changed) note += 'Role models were just installed; if heliotrop-* agent types are not listed, ' +
        'spawn without agent_type this session.\n';
      if (sync.unmanaged.length) note += 'Left unmanaged (no Heliotrop marker): ' + sync.unmanaged.join(', ') + '.\n';
    } catch {
      note += 'Role models could not be installed; spawn without agent_type this session.\n';
    }
    note += 'Contract model names map to variants: haiku->-light, sonnet->-standard, opus->-strong (also model ids ' +
      'containing them). Where the contract or the orchestrator rules say to pass a model (even "Pass a model for an ' +
      'explicit choice"), choose the variant instead; agent-model overrides are supported here. Without a contract ' +
      'choice use the role\'s default tier';
    if (table) {
      const defaults = c.ENGINE_AGENTS.map(role => {
        const alias = agents.aliasOf(table, c.readAgentModel(contract, role)) || table.roles[role];
        return table.tiers[alias] ? role + ' ' + table.tiers[alias].tier : '';
      }).filter(Boolean);
      if (defaults.length) note += ': ' + defaults.join(', ');
    }
    note += '.\n';
    start.context = note + '\n' + start.context;
  }
  return output(input.hook_event_name, start.context, start.user);
}

function succeeded(response) {
  if (!response) return false;
  if (typeof response === 'string') {
    try { response = JSON.parse(response); } catch { /* model-facing patch output */ }
  }
  if (!response || response.error || response.success === false) return false;
  const exit = response.exit_code ?? response.metadata?.exit_code;
  if (exit != null && exit !== 0) return false;
  const text = typeof response === 'string' ? response : response.output;
  return response.success === true || exit === 0 ||
    (typeof text === 'string' && /^Success\. Updated the following files:\r?\n/.test(text));
}

function patchFiles(input) {
  const patch = input.tool_input?.command;
  if (input.tool_name !== 'apply_patch' || typeof patch !== 'string' || !succeeded(input.tool_response)) return [];
  const lines = patch.trim().split(/\r?\n/);
  if (lines[0] !== '*** Begin Patch' || lines.at(-1) !== '*** End Patch') return [];
  const files = new Set();
  for (let i = 1; i < lines.length; i++) {
    const header = /^\*\*\* (Add|Update) File: (.+)$/.exec(lines[i]);
    if (!header) continue;
    const move = header[1] === 'Update' && /^\*\*\* Move to: (.+)$/.exec(lines[i + 1]);
    files.add(path.resolve(input.cwd, move ? move[1] : header[2]));
  }
  return [...files];
}

function postTool(input, project, contract) {
  let notice;
  try {
    notice = state.session(input, project, data => state.notice(data, input, contract));
  } catch { /* Missing context state must not suppress edit checks. */ }
  const template = c.readOnEdit(contract);
  const files = template && patchFiles(input);
  const failures = files.length ? runOnEdit(project, template, files) : [];
  const context = [notice?.context, ...failures].filter(Boolean).join('\n');
  return output(input.hook_event_name, context, notice?.user);
}

function dispatch(input) {
  if (typeof input.cwd !== 'string' || !path.isAbsolute(input.cwd)) return;
  const project = c.findProjectDir(input.cwd);
  const contract = project && c.readContract(project);
  if (input.hook_event_name === 'SessionStart') return startup(input, project, contract);
  if (!project) return;

  switch (input.hook_event_name) {
    case 'PostModelRequest':
      state.session(input, project, data => state.record(data, input));
      return;
    case 'PostCompact':
      state.session(input, project, data => state.compact(data, input));
      return;
    case 'PostToolUse':
      return postTool(input, project, contract);
    case 'SubagentStop': {
      if (!state.session(input, project, data => state.knownAgent(data, input))) return;
      state.archive(input, true);
      if (input.stop_hook_active !== false || typeof input.last_assistant_message !== 'string') return;
      const reason = c.returnReason(input.last_assistant_message);
      if (reason) return { decision: 'block', reason };
      return;
    }
    case 'Stop':
      state.archive(input, false);
  }
}

try {
  const result = dispatch(c.readInput());
  if (result) process.stdout.write(JSON.stringify(result));
} catch {
  // Hooks are advisory. A malformed event must never approve, block or rewrite a tool.
  process.stderr.write('Heliotrop could not process the Codex hook event.\n');
}
