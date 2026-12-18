// PostToolUse(Edit|Write): run the contract's optional `on-edit:` command for the edited file.
// No contract, no `on-edit:` line, or a value of "none" means nothing to do. The path reaches the command through the
// ON_EDIT_FILE environment variable, never interpolated into the command string; the command has a timeout below the
// hook's.
'use strict';
const { runOnEdit } = require('./on-edit');
const c = require('./common');

const TIMEOUT_MS = 110 * 1000; // below the hook's 120 s timeout in hooks.json

const input = c.readInput();
const projectDir = c.findProjectDir(c.startDir(input));
if (!projectDir) process.exit(0);

const template = c.readOnEdit(c.readContract(projectDir));
if (!template) process.exit(0);

const file = input.tool_input && input.tool_input.file_path;
if (!file) process.exit(0);

const failures = runOnEdit(projectDir, template, [file], TIMEOUT_MS);
if (failures.length) {
  process.stderr.write(failures.join('\n') + '\n');
  process.exitCode = 2;
}
