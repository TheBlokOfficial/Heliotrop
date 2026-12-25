// PreToolUse (file and shell tools): asks the user before a change to the document that the contract's
// `direction-document:` names, in the project or in any other checkout of it (a worktree, a slot). A file tool is
// asked about when it targets the document, a shell command when it names the document and is not plainly read-only.
// Subagents are asked about too. Only in projects with a contract that has the line. Always exit 0.
// It is a reminder with a click, not a security boundary: a command that reaches the document through a wildcard, a
// script or a merge is not noticed.
'use strict';
const path = require('path');
const c = require('./common');

// How a part of a command may begin to count as read-only. `git add` and `git commit` only record a change that is
// already in the file.
const READ_ONLY = [
  /^git(\s+(--no-pager|-C\s+("[^"]*"|'[^']*'|\S+)))*\s+(status|diff|log|show|blame|grep|add|commit)(?![\w-])/i,
  /^(Get-Content|cat|head|tail|Select-String|rg|grep|Get-ChildItem|ls|Test-Path)(?![\w-])/i,
  /^(Select-Object|Measure-Object|wc)(?![\w-])/i, // usual ends of a pipe
];
const QUOTED = /@'[\s\S]*?\n'@|@"[\s\S]*?\n"@|"[^"]*"|'[^']*'/g; // PowerShell here-strings, then plain quotes
const SEPARATORS = /[;\r\n]|\|\||(?<!>)&/; // between statements; the `&` of `2>&1` is not one

function isReadOnly(part) {
  const start = part.replace(/^[\s(]+/, '');
  return READ_ONLY.some((form) => form.test(start));
}

function targets(file, doc, cwd) {
  const slashed = path.resolve(cwd || '', file).replace(/\\/g, '/');
  return slashed.toLowerCase().endsWith(`/${doc.toLowerCase()}`);
}

// Whether a command may change the document. The file name is enough to name it, because a command may run in its folder.
function mayChange(command, doc) {
  const name = path.posix.basename(doc).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const named = new RegExp(`(?<![\\w.-])${name}(?![\\w-])`, 'i');
  const redirected = new RegExp(`>.*${named.source}`, 'i');
  // A separator or `>` inside quotes is text: `rg "a|b" <document>`, a commit message.
  const text = command.replace(QUOTED, (quoted) => quoted.replace(/[;&|>\r\n]/g, ' '));
  return text.split(SEPARATORS).some((statement) => named.test(statement) &&
    (redirected.test(statement) || !statement.split('|').every(isReadOnly)));
}

function run(input) {
  const { file_path: file, notebook_path: notebook, command } = input.tool_input || {};
  const projectDir = c.findProjectDir(c.startDir(input));
  const doc = projectDir && c.readDirectionDocument(c.readContract(projectDir));
  if (!doc) return;
  const target = file || notebook;
  if (!(target ? targets(target, doc, input.cwd) : command && mayChange(command, doc))) return;
  process.stdout.write(JSON.stringify({
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      permissionDecision: 'ask',
      permissionDecisionReason: `This may change ${doc}, the document that sets the project's direction, so it needs ` +
        'the user\'s approval.',
    },
  }));
}

try { run(c.readInput()); } catch (e) { /* never fail the call */ }
