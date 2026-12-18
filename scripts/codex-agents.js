// Generates Codex custom-agent TOML files from the Claude role sources. Used by stage.js and the tests.
'use strict';
const assert = require('node:assert/strict');

const MARKER = '# heliotrop-managed: ';

// map: { <claude alias>: { model, effort } }. The Claude frontmatter model is the single source of truth.
function agentToml({ id, description, body, claudeModel, version }, map) {
  const entry = map[claudeModel];
  assert(entry?.model && entry.effort, 'No Codex model for the Claude model "' + claudeModel + '" of role ' + id);
  const bad = /[\u0000-\u0008\u000b-\u001f\u007f]/;
  assert(!bad.test(description) && description.isWellFormed() && !bad.test(id), 'Invalid description or id: ' + id);
  const text = body.replace(/\r\n?/g, '\n').trim() + '\n\nFollow the `helio-protocol` skill.\n';
  assert(!text.includes("'''"), 'Role body contains a TOML literal delimiter: ' + id);
  assert(!/[\u0000-\u0008\u000b-\u001f\u007f]/.test(text), 'Role body contains control characters: ' + id);
  return MARKER + version + '\n' +
    'name = ' + JSON.stringify('heliotrop-' + id) + '\n' +
    'description = ' + JSON.stringify(description) + '\n' +
    'model = ' + JSON.stringify(entry.model) + '\n' +
    'model_reasoning_effort = ' + JSON.stringify(entry.effort) + '\n' +
    "developer_instructions = '''\n" + text + "'''\n";
}

module.exports = { agentToml, MARKER };
