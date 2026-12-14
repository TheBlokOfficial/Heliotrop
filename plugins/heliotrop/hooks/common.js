// Shared by all hooks: the engine's numbers (the only place that states them), finding the project, reading the
// contract (.claude/heliotrop/contract.md, or the 3.x .claude/contract.md until helio-init migrates it) and its
// hook keys. Nothing here writes or prints.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');

// Defaults; a contract overrides the first three with `context-budget:` (one value or per model) and `main-context:`.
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

// The parsed `context-budget:` line: { all, models: [{ name, tokens }] } (`all` NaN when no bare value); null when the
// line is absent or any item is invalid. Items are comma-separated: a bare `<tokens>` for every model, or
// `<model> <tokens>` for the models whose id contains <model> (e.g. `opus 150k, sonnet 100k`).
function budgetValue(contract) {
  const m = String(contract || '').match(BUDGET_LINE);
  if (!m) return null;
  const out = { all: NaN, models: [] };
  for (const item of m[1].split(',').map((s) => s.trim())) {
    const pm = item.match(/^([a-z][a-z0-9._-]*)\s+(\S+)$/i);
    const n = parseTokens(pm ? pm[2] : item);
    if (!(n > 0)) return null;
    if (pm) out.models.push({ name: pm[1].toLowerCase(), tokens: n });
    else if (out.all > 0) return null;
    else out.all = n;
  }
  return out;
}

const AGENT_MODEL_LINE = /^agent-model:[ \t]*([^\r\n#]*)/m;

// The parsed `agent-model:` line: { agents: { <name>: model }, default } (`default` '' when absent); null when the line
// is absent or any item is invalid. Items are comma-separated `<agent> <model>` (an engine agent's short name) or
// `default <model>` for the engine agents not named; a model is an alias or id the Agent tool accepts, e.g. `sonnet`.
function agentModelValue(contract) {
  const m = String(contract || '').match(AGENT_MODEL_LINE);
  if (!m) return null;
  const out = { agents: {}, default: '' };
  for (const item of m[1].split(',').map((s) => s.trim())) {
    const pm = item.match(/^([a-z][a-z-]*)\s+([a-z][a-z0-9._-]*)$/i);
    if (!pm) return null;
    const name = pm[1].toLowerCase();
    const model = pm[2].toLowerCase();
    if (name === 'default') {
      if (out.default) return null;
      out.default = model;
    } else {
      if (!ENGINE_AGENTS.includes(name) || out.agents[name]) return null;
      out.agents[name] = model;
    }
  }
  return out;
}

// The model the contract sets for an engine agent (short name, e.g. `researcher`): its own item, else `default`;
// '' when there is no contract text, no valid line or no item for it.
function readAgentModel(contract, agent) {
  const v = agentModelValue(contract);
  if (!v) return '';
  const name = String(agent || '').toLowerCase();
  return ENGINE_AGENTS.includes(name) ? v.agents[name] || v.default : '';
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

// The subagent budget for a model id (e.g. `claude-opus-4-5`): the first `<model> <tokens>` item whose name the id
// contains, else the bare value, else the default. No contract text or an invalid line gives the default.
function readBudget(contract, model) {
  const v = budgetValue(contract);
  if (!v) return DEFAULT_BUDGET;
  const id = String(model || '').toLowerCase();
  const hit = id ? v.models.find((x) => id.includes(x.name)) : null;
  return hit ? hit.tokens : v.all > 0 ? v.all : DEFAULT_BUDGET;
}

// The budget as the orchestrator rules state it: `100k`, or `150k for opus, 100k for sonnet, 100k otherwise`.
function describeBudget(contract) {
  const v = budgetValue(contract);
  if (!v || !v.models.length) return formatK(readBudget(contract));
  return v.models.map((x) => `${formatK(x.tokens)} for ${x.name}`)
    .concat(`${formatK(v.all > 0 ? v.all : DEFAULT_BUDGET)} otherwise`).join(', ');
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
  if (b && !budgetValue(text)) bad.push(b[0].trim());
  const m = text.match(MAIN_LINE);
  if (m && !mainValue(text)) bad.push(m[0].trim());
  const a = text.match(AGENT_MODEL_LINE);
  if (a && !agentModelValue(text)) bad.push(a[0].trim());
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
  describeBudget, readAgentModel, readMainPoints, invalidNumberLines, readOnEdit, formatK,
};
