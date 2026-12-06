// Shared by all hooks: the engine's numbers (the only place that states them), finding the project, reading the
// contract (.claude/heliotrop/contract.md, or the 3.x .claude/contract.md until helio-init migrates it) and its
// hook keys. Nothing here writes or prints.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');

// Defaults; a contract overrides the first three with `context-budget:` and `main-context:`.
const DEFAULT_BUDGET = 100000; // subagent budget
const DEFAULT_MAIN_NOTICE = 160000; // main context: notice point
const DEFAULT_MAIN_HARD = 200000; // main context: hard point
const MAIN_REMIND_STEP = 50000; // main context: reminder every further step past the hard point
const WARN_AT = 0.8; // share of the subagent budget for the first subagent notice
const REMIND_EVERY = 0.2; // share of the subagent budget between subagent reminders once it is passed
const RETURN_MAX_LINES = 12; // engine agent's return: hard limit (helio-protocol, Return, states the same numbers)
const RETURN_MAX_CHARS = 1200;
const RETURN_FIELDS = ['Status', 'Result', 'Versions', 'Deviations', 'Questions', 'Check by hand', 'Details'];
const ENGINE_AGENTS = ['doc-writer', 'implementer', 'researcher', 'reviewer', 'test-writer', 'verifier'];
const STATE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const STATE_DIR = path.join(os.tmpdir(), 'heliotrop-context-budget');

const CONTRACT = path.join('.claude', 'heliotrop', 'contract.md');
const CONTRACT_3X = path.join('.claude', 'contract.md'); // read until helio-init migrates it
const LEGACY_NOTES = path.join('.claude', 'project.md');

function readInput() {
  try { return JSON.parse(fs.readFileSync(0, 'utf8').replace(/^﻿/, '') || '{}') || {}; } catch (e) { return {}; }
}

// Where to start looking for the project: the same source in every hook.
function startDir(input) {
  return process.env.CLAUDE_PROJECT_DIR || (input && input.cwd) || process.cwd();
}

// Nearest directory, from `cwd` upwards, that holds one of `rels`; null when none does.
function findUp(cwd, rels) {
  let dir = path.resolve(cwd || process.cwd());
  for (;;) {
    if (rels.some((rel) => fs.existsSync(path.join(dir, rel)))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

// The project dir: nearest directory from `cwd` upwards with a contract (4.x or 3.x path); null when there is none.
function findProjectDir(cwd) {
  return findUp(cwd, [CONTRACT, CONTRACT_3X]);
}

// A directory with earlier-version project notes (`.claude/project.md`) and no contract; null otherwise.
function findLegacyDir(cwd) {
  return findProjectDir(cwd) ? null : findUp(cwd, [LEGACY_NOTES]);
}

// The contract file of a project dir, relative to it: the 4.x path when it exists, else the 3.x one.
function contractFile(projectDir) {
  return fs.existsSync(path.join(projectDir, CONTRACT)) ? CONTRACT : CONTRACT_3X;
}

function readContract(projectDir) {
  try { return fs.readFileSync(path.join(projectDir, contractFile(projectDir)), 'utf8'); } catch (e) { return ''; }
}

// `100000`, `100_000` or `100k` -> 100000; anything else -> NaN.
function parseTokens(s) {
  const m = String(s || '').trim().match(/^([0-9][0-9_]*)\s*(k)?$/i);
  if (!m) return NaN;
  const n = parseInt(m[1].replace(/_/g, ''), 10);
  return m[2] ? n * 1000 : n;
}

const BUDGET_LINE = /^context-budget:[ \t]*([^\r\n#]*)/m;
const MAIN_LINE = /^main-context:[ \t]*([^\r\n#]*)/m;

// The value of a `context-budget:` line; NaN when the line is absent or invalid.
function budgetValue(contract) {
  const m = String(contract || '').match(BUDGET_LINE);
  const n = m ? parseTokens(m[1]) : NaN;
  return n > 0 ? n : NaN;
}

// The pair of a `main-context: <notice> / <hard>` line; null when the line is absent or invalid.
function mainValue(contract) {
  const m = String(contract || '').match(MAIN_LINE);
  const parts = m ? m[1].split('/') : [];
  if (parts.length !== 2) return null;
  const notice = parseTokens(parts[0]);
  const hard = parseTokens(parts[1]);
  return notice > 0 && hard >= notice ? { notice, hard } : null;
}

// `context-budget: <tokens>`; no contract text or no valid value gives the default.
function readBudget(contract) {
  const n = budgetValue(contract);
  return n > 0 ? n : DEFAULT_BUDGET;
}

// `main-context: <notice> / <hard>`; no contract text or no valid pair gives the defaults.
function readMainPoints(contract) {
  return mainValue(contract) || { notice: DEFAULT_MAIN_NOTICE, hard: DEFAULT_MAIN_HARD };
}

// Number lines that are present but invalid (their default applies), each as written, trimmed.
function invalidNumberLines(contract) {
  const text = String(contract || '');
  const bad = [];
  const b = text.match(BUDGET_LINE);
  if (b && !(budgetValue(text) > 0)) bad.push(b[0].trim());
  const m = text.match(MAIN_LINE);
  if (m && !mainValue(text)) bad.push(m[0].trim());
  return bad;
}

// `on-edit: <command> {file}`; '' when absent, `none` or an unfilled `<...>` placeholder.
function readOnEdit(contract) {
  const m = String(contract || '').match(/^on-edit:[ \t]*(.*)$/m);
  const template = m ? m[1].trim() : '';
  return !template || template === 'none' || template.startsWith('<') ? '' : template;
}

// 150000 -> `150k`
function formatK(n) {
  return `${Math.round(n / 1000)}k`;
}

module.exports = {
  DEFAULT_BUDGET, DEFAULT_MAIN_NOTICE, DEFAULT_MAIN_HARD, MAIN_REMIND_STEP, WARN_AT, REMIND_EVERY, STATE_MAX_AGE_MS,
  STATE_DIR, CONTRACT, CONTRACT_3X, LEGACY_NOTES, RETURN_MAX_LINES, RETURN_MAX_CHARS, RETURN_FIELDS, ENGINE_AGENTS,
  readInput, startDir, findProjectDir, findLegacyDir, contractFile, readContract, parseTokens, readBudget,
  readMainPoints, invalidNumberLines, readOnEdit, formatK,
};
