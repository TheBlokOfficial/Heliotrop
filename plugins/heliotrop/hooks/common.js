// Shared by both hosts: contract discovery, startup, context notices and agent returns.
// The adapters handle host events and state. Nothing here writes or prints.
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

const CONTRACT = path.join('.heliotrop', 'contract.md');
const CONTRACT_4X = path.join('.claude', 'heliotrop', 'contract.md');
const CONTRACT_3X = path.join('.claude', 'contract.md'); // read until helio-init migrates it
const CONTRACTS = [CONTRACT, CONTRACT_4X, CONTRACT_3X];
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

// The nearest project wins. Within one project prefer 5.x, then 4.x, then 3.x.
function findProjectDir(cwd) {
  return findUp(cwd, CONTRACTS);
}

// A directory with earlier-version project notes (`.claude/project.md`) and no contract; null otherwise.
function findLegacyDir(cwd) {
  return findProjectDir(cwd) ? null : findUp(cwd, [LEGACY_NOTES]);
}

function contractFile(projectDir) {
  return CONTRACTS.find((file) => fs.existsSync(path.join(projectDir, file))) || CONTRACT;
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

// Read the contract for settings only. The session reads the document itself by absolute path.
function startup(cwd, pluginRoot, initName) {
  const projectDir = findProjectDir(cwd);
  if (!projectDir) {
    if (!findLegacyDir(cwd)) return null;
    return {
      context: 'Project notes from an earlier engine version found (.claude/project.md); the engine is inactive ' +
        `until they are migrated with ${initName}.`,
      user: '',
    };
  }
  const file = contractFile(projectDir);
  const contract = readContract(projectDir);
  const points = readMainPoints(contract);
  const slash = (p) => p.split(path.sep).join('/');
  const values = {
    'context-budget': describeBudget(contract),
    'main-notice': formatK(points.notice),
    'main-hard': formatK(points.hard),
    'main-remind': formatK(MAIN_REMIND_STEP),
    'contract-path': path.join(projectDir, file),
    'state-dir': slash(path.dirname(file === CONTRACT ? CONTRACT : CONTRACT_4X)),
    'working-path': path.join(pluginRoot, 'core', 'working.md'),
  };
  let rules;
  try {
    rules = fs.readFileSync(path.join(pluginRoot, 'core', 'orchestrator.md'), 'utf8');
  } catch (e) {
    const message = 'Cannot load core/orchestrator.md. Check the plugin installation.';
    return { context: message, user: message };
  }
  // One pass so a path cannot introduce another placeholder.
  rules = rules.replace(/\{\{([a-z-]+)\}\}/g, (match, key) => values[key] || match);
  const notices = [];
  if (file !== CONTRACT) {
    const version = file === CONTRACT_4X ? '4.x' : '3.x';
    notices.push(`Contract at the ${version} path ${slash(file)}: run ${initName} to migrate it to ${slash(CONTRACT)}.`);
  }
  if (!contract.trim()) notices.push(`Contract ${slash(file)} is empty or unreadable: the engine runs on its defaults; ` +
    `run ${initName} to review it.`);
  for (const line of invalidNumberLines(contract)) notices.push(`Contract line ignored, invalid value (the default applies): ${line}`);
  const user = notices.join('\n');
  return { context: rules.trimEnd() + '\n' + (user ? `\n${user}\n` : ''), user };
}

// Each adapter supplies the latest input measurement and the last level sent in this context.
function contextNotice(contract, tokens, isAgent, model, sent = -1) {
  if (!Number.isSafeInteger(tokens) || tokens <= 0) return null;
  const k = formatK;
  if (isAgent) {
    const budget = readBudget(contract, model);
    if (tokens < budget * WARN_AT) return null;
    const level = tokens < budget ? 0 : 1 + Math.floor((tokens - budget) / (budget * REMIND_EVERY));
    if (level <= sent) return null;
    const text = level === 0
      ? `Context budget: ~${k(tokens)} tokens of the ~${k(budget)} slice budget; plan to finish within it`
      : level === 1
        ? `Context budget: ~${k(tokens)} tokens, past the ~${k(budget)} slice budget; wrap up and return ` +
          '`Status: partial`'
        : `Context budget: ~${k(tokens)} tokens, far past the ~${k(budget)} slice budget; stop now and return ` +
          '`Status: partial`';
    return { level, context: `${text} (helio-protocol, Budget).`, user: '' };
  }

  const { notice, hard } = readMainPoints(contract);
  if (tokens < notice) return null;
  const level = tokens < hard ? 0 : 1 + Math.floor((tokens - hard) / MAIN_REMIND_STEP);
  if (level <= sent) return null;
  const rules = "; act on it per the orchestrator's `## Core rules`.";
  if (level === 0) return {
    level,
    context: `Main context: ~${k(tokens)} tokens, notice point (~${k(notice)}) reached${rules}`,
    user: `Main context: ~${k(tokens)} tokens. The context is large; planning the landing.`,
  };
  // A jump past the hard point still gets the hard-point notice first.
  if (level === 1 || sent < 1) return {
    level,
    context: `Main context: ~${k(tokens)} tokens, hard point (~${k(hard)}) reached${rules}`,
    user: `Main context: ~${k(tokens)} tokens, limit (~${k(hard)}) reached; handing over.`,
  };
  return {
    level,
    context: `Main context: ~${k(tokens)} tokens, past the ~${k(hard)} hard point; hand over now if not ` +
      "done (orchestrator's `## Core rules`).",
    user: `Main context: ~${k(tokens)} tokens, past the ~${k(hard)} limit.`,
  };
}

function returnReason(text) {
  const out = [];
  const body = text.trim().replace(/^```[^\n]*\n|\n```$/g, '');
  const lines = body.split('\n').filter((l) => l.trim());
  if (lines.length > RETURN_MAX_LINES) out.push(`${lines.length} lines (max ${RETURN_MAX_LINES})`);
  if (body.length > RETURN_MAX_CHARS) out.push(`${body.length} characters (max ${RETURN_MAX_CHARS})`);
  const missing = RETURN_FIELDS.filter((f) => !new RegExp(`^\\s*[*_]*${f}[*_]*:`, 'mi').test(body));
  if (missing.length) out.push(`missing fields: ${missing.join(', ')} (write "none" when empty)`);
  if (!out.length) return '';
  return `Return format (helio-protocol, Return): ${out.join('; ')}. Return again in the fixed skeleton, every ` +
    'field present, within the limit; move file lists, path:line citations, technical detail and process ' +
    'narration into the Details document and keep only what the orchestrator decides on.';
}

module.exports = {
  DEFAULT_BUDGET, DEFAULT_MAIN_NOTICE, DEFAULT_MAIN_HARD, MAIN_REMIND_STEP, WARN_AT, REMIND_EVERY, STATE_MAX_AGE_MS,
  STATE_DIR, CONTRACT, CONTRACT_4X, CONTRACT_3X, LEGACY_NOTES, RETURN_MAX_LINES, RETURN_MAX_CHARS, RETURN_FIELDS, ENGINE_AGENTS,
  readInput, startDir, findProjectDir, findLegacyDir, contractFile, readContract, parseTokens, readBudget,
  describeBudget, readAgentModel, readMainPoints, invalidNumberLines, readOnEdit, formatK,
  startup, contextNotice, returnReason,
};
