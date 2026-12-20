'use strict';
const path = require('path');
const c = require('./common');
const agents = require('./codex-agents');

const root = path.resolve(__dirname, '..');

function delegation(project, contract) {
  const table = agents.tiers(root);
  const lines = [
    'Codex delegation: inspect the spawn tool schema. Use fork_turns: "none" and a self-contained message.',
    'Pass the selected heliotrop-<role>-<tier> via agent_type when available, omitting model and reasoning_effort. ' +
      'Otherwise spawn with model and reasoning_effort from the selected tier below.',
    'Use a unique task_name for the slice if accepted. Begin the message with HELIOTROP_ROLE=<role> on its own line.',
    'Tell the agent to read the role `' + path.join(root, 'roles', '<role>.md') + '` and protocol `' +
      path.join(root, 'skills', 'helio-protocol', 'SKILL.md') + '`.',
    'Give absolute paths to read for the contract below, project instructions under `' + project + '` and brief files. ' +
      'Precedence: user, contract, engine rules.',
  ];
  if (table) {
    lines.push('Tiers (model / reasoning_effort): ' + Object.entries(table.tiers).map(([alias, entry]) =>
      entry.tier + ' (' + alias + '): ' + entry.model + ' / ' + entry.effort).join(', ') + '.');
    const defaults = [];
    const unsupported = [];
    for (const role of c.ENGINE_AGENTS) {
      const override = c.readAgentModel(contract, role);
      const alias = agents.aliasOf(table, override);
      if (override && !alias) unsupported.push(role + '=' + override);
      const tier = table.tiers[alias || table.roles[role]]?.tier;
      if (tier) defaults.push(role + '=' + tier);
    }
    lines.push('Use an explicit tier choice if given. Effective defaults: ' + defaults.join(', ') + '.');
    if (unsupported.length) lines.push('Unsupported contract model choices (role defaults apply): ' + unsupported.join(', ') + '.');
  } else {
    lines.push('The packaged tier table is unavailable. Report this before choosing a model.');
  }
  lines.push('Check the return yourself if automatic validation is unavailable. Allow at most one correction in total, ' +
    'including a hook correction. Context notices require measured, attributable input.');
  return lines.join('\n');
}

// Both entry points render the same context. Session state and native agent installation belong to the hook.
function startup(cwd) {
  const start = c.startup(cwd, root, '$helio-init');
  const project = c.findProjectDir(cwd);
  if (!project) return start ? { ...start, project } : null;
  const note = delegation(project, c.readContract(project));
  return { ...start, project, context: note + '\n\n' + start.context };
}

if (require.main === module) {
  const start = startup(process.cwd());
  process.stdout.write(start?.context || 'Heliotrop is not set up in this project. Use $helio-init to set it up.\n');
}

module.exports = { startup };
