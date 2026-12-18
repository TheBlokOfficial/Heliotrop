// Both hosts use the same local approval for one physical project root and one exact command.
// Only the explicit CLI below may grant trust. A contract in a checkout cannot grant itself access.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createHash } = require('crypto');
const { spawnSync } = require('child_process');
const c = require('./common');

function digest(value) {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

function inside(root, file) {
  const rel = path.relative(root, file);
  return !path.isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + path.sep);
}

// Keep trust out of the project, even through a junction or a redirected home directory.
function approvalFile(root, create) {
  // ~/.claude is often a link (dotfile managers): resolve it, then require real directories below it.
  const claude = path.join(fs.realpathSync.native(os.homedir()), '.claude');
  if (create && !fs.existsSync(claude)) fs.mkdirSync(claude, { mode: 0o700 });
  let dir = fs.realpathSync.native(claude);
  if (inside(root, dir)) throw new Error('Cannot store on-edit approvals inside a project.');
  for (const part of ['heliotrop', 'on-edit']) {
    dir = path.join(dir, part);
    if (inside(root, dir)) throw new Error('Cannot store on-edit approvals inside a project.');
    if (create && !fs.existsSync(dir)) fs.mkdirSync(dir, { mode: 0o700 });
    if (!fs.lstatSync(dir).isDirectory()) throw new Error('Expected a local directory for on-edit approvals.');
  }
  const file = path.join(dir, digest(root) + '.json');
  if (fs.existsSync(file) && !fs.lstatSync(file).isFile()) throw new Error('Invalid on-edit approval file.');
  return file;
}

function trusted(root, template) {
  try {
    const approval = JSON.parse(fs.readFileSync(approvalFile(root, false), 'utf8'));
    return approval.project === root && approval.commandHash === digest(template);
  } catch (e) { return false; }
}

function manageApproval(action, projectDir, expected) {
  if (!projectDir || !['trust', 'revoke'].includes(action)) {
    throw new Error('Usage: node hooks/on-edit.js trust <project> "<exact command>" | revoke <project>');
  }
  const root = fs.realpathSync.native(projectDir);
  if (action === 'revoke') {
    fs.unlinkSync(approvalFile(root, false));
    return;
  }
  const template = c.readOnEdit(c.readContract(root));
  if (!template || template !== expected) throw new Error('The on-edit command is absent or differs from the supplied command.');
  const file = approvalFile(root, true);
  const record = JSON.stringify({ project: root, commandHash: digest(template) });
  if (fs.existsSync(file)) fs.unlinkSync(file);
  fs.writeFileSync(file, record, { flag: 'wx', mode: 0o600 });
}

// The whole batch shares a deadline. The filename is environment data, never shell source.
function runOnEdit(projectDir, template, files, timeoutMs = 110000) {
  if (!template || !files.length) return [];
  const deadline = Date.now() + timeoutMs;
  const root = fs.realpathSync.native(projectDir);
  if (!trusted(root, template)) {
    return ['On-edit check skipped: this project and command require local approval via hooks/on-edit.js trust.'];
  }
  const win = process.platform === 'win32';
  const command = template.split('{file}').join(win ? '"$env:ON_EDIT_FILE"' : '"$ON_EDIT_FILE"');
  const shell = win ? path.join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe') : '/bin/sh';
  const args = win ? ['-NoProfile', '-NonInteractive', '-Command', command] : ['-c', command];
  const seen = new Set();
  const failures = [];
  for (const name of files) {
    if (typeof name !== 'string' || !name) continue;
    const file = path.resolve(projectDir, name);
    if (!inside(projectDir, file)) continue;
    try {
      const actual = fs.realpathSync.native(file);
      if (!inside(root, actual) || !fs.statSync(actual).isFile() || seen.has(actual)) continue;
      seen.add(actual);
    } catch (e) { continue; } // deleted or inaccessible
    const timeout = deadline - Date.now();
    if (timeout <= 0) {
      failures.push('On-edit timeout: remaining files were not checked.');
      break;
    }
    const result = spawnSync(shell, args, {
      cwd: root, encoding: 'utf8', timeout, windowsHide: true,
      env: { ...process.env, ON_EDIT_FILE: file },
    });
    if (result.status === 0) continue;
    const output = `${result.stdout || ''}${result.stderr || ''}${result.error ? result.error.message : ''}`.trim();
    failures.push(`On-edit check failed for ${file}:\n${output.slice(0, 4000)}`);
  }
  return failures;
}

if (require.main === module) {
  try {
    manageApproval(...process.argv.slice(2));
  } catch (e) {
    process.stderr.write(e.message + '\n');
    process.exitCode = 1;
  }
}

module.exports = { runOnEdit };
