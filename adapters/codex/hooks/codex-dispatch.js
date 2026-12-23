'use strict';
const path = require('path');
const c = require('./common');
const { runOnEdit } = require('./on-edit');
const state = require('./codex-session');
const agents = require('./codex-agents');
const { startup: renderStartup } = require('./codex-startup');

function output(event, context, user) {
  const result = {};
  if (context) result.hookSpecificOutput = { hookEventName: event, additionalContext: context };
  if (user) result.systemMessage = user;
  if (context || user) return result;
}

function startup(input) {
  const start = renderStartup(input.cwd);
  if (!start) return;
  if (start.project) {
    try {
      state.session(input, start.project, () => {});
    } catch {
      start.user += '\nHeliotrop could not initialize context and report tracking.';
    }
    const root = path.resolve(__dirname, '..');
    const notes = [];
    try {
      const sync = agents.sync(root, state.home);
      if (sync.changed) notes.push('Role models were just installed. Use the model and reasoning_effort route if their agent types are unavailable.');
      if (sync.unmanaged.length) notes.push('Left unmanaged (no Heliotrop marker): ' + sync.unmanaged.join(', ') + '.');
    } catch {
      notes.push('Role models could not be installed. Use the model and reasoning_effort route.');
    }
    if (notes.length) start.context = notes.join('\n') + '\n\n' + start.context;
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
  if (input.hook_event_name === 'SessionStart') return startup(input);
  const project = c.findProjectDir(input.cwd);
  const contract = project && c.readContract(project);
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
      let reason = c.returnReason(input.last_assistant_message);
      const rest = c.returnReason(input.last_assistant_message, false);
      if (reason !== rest && !state.session(input, project, data => state.firstLengthRejection(data, input))) reason = rest;
      if (reason) return { decision: 'block', reason: `${reason} ${c.WAITING_HINT}` };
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
