// PostToolUse(Edit|Write): run the contract's optional `on-edit:` command for the edited file.
// No contract, no `on-edit:` line, or a value of "none" means nothing to do. The path reaches the command through the
// ON_EDIT_FILE environment variable, never interpolated into the command string; the command has a timeout below the
// hook's.
'use strict';
const { spawnSync } = require('child_process');
const c = require('./common');

const TIMEOUT_MS = 110 * 1000; // below the hook's 120 s timeout in hooks.json

const input = c.readInput();
const projectDir = c.findProjectDir(c.startDir(input));
if (!projectDir) process.exit(0);

const template = c.readOnEdit(c.readContract(projectDir));
if (!template) process.exit(0);

const file = input.tool_input && input.tool_input.file_path;
if (!file) process.exit(0);

const win = process.platform === 'win32';
const command = template.split('{file}').join(win ? '"$env:ON_EDIT_FILE"' : '"$ON_EDIT_FILE"');
const options = {
  cwd: projectDir, encoding: 'utf8', timeout: TIMEOUT_MS, env: Object.assign({}, process.env, { ON_EDIT_FILE: file }),
};
const result = win
  ? spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', command], options)
  : spawnSync('/bin/sh', ['-c', command], options);

if (result.status === 0) process.exit(0);
const output = `${result.stdout || ''}${result.stderr || ''}${result.error ? result.error.message : ''}`.trim();
process.stderr.write(`On-edit check failed for ${file}:\n${output.slice(0, 4000)}\n`);
process.exit(2);
