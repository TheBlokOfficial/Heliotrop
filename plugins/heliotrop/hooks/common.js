// Shared by both hosts: contract discovery, startup, context notices and agent returns.
// The adapters handle host events and state. Nothing here writes or prints.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');

// Defaults; a contract overrides the first two with `context-budget:` (one value or per model) and `main-context:`.
const DEFAULT_BUDGET = 200000; // subagent backstop
const DEFAULT_MAIN = 200000; // main context point
const BUDGET_REPEAT_STEP = 50000; // the subagent notice repeats every further step past the backstop
const EARLY_SHARES = [0.5, 0.75]; // shares of the backstop at which a subagent gets a note, once each
const USER_SILENT_MS = 30 * 60 * 1000; // a user silent for this long counts as away
const RETURN_MAX_LINES = 12; // engine agent's return: the target (helio-protocol, Return, states the same numbers)
const RETURN_MAX_CHARS = 1200;
// A return is sent back for length only above this, and once per agent: writing a long report again costs a turn and
// loses content the caller asked for.
const RETURN_REJECT_CHARS = 4000;
const RETURN_FIELDS = ['Status', 'Result', 'Versions', 'Deviations', 'Questions', 'Check by hand', 'Details'];
const WAITING_HINT = 'If you are only waiting for your own background command, end your turn with the one line ' +
  '`Status: waiting — <what runs>` instead.';
const ENGINE_AGENTS = ['doc-writer', 'implementer', 'researcher', 'reviewer', 'test-writer', 'verifier'];
const STATE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const STATE_DIR = path.join(os.tmpdir(), 'heliotrop-context-budget');

const CONTRACT = path.join('.claude', 'heliotrop', 'contract.md');
const CONTRACT_3X = path.join('.claude', 'contract.md'); // read until helio-init migrates it
const CONTRACTS = [CONTRACT, CONTRACT_3X];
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

// The nearest project wins. Within one project prefer the current path, then 3.x.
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
// `default <model>` for the engine agents not named; the model is any word here, and each host checks it against the names it takes.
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

const CALL_MODELS = ['sonnet', 'opus', 'haiku', 'fable']; // the values the Agent tool's `model` accepts

// The contract's model for an engine agent when a call can pass it; '' when there is none or the Agent tool would refuse
// it (a full id, `inherit`, a typo).
function readCallModel(contract, agent) {
  const model = readAgentModel(contract, agent);
  return CALL_MODELS.includes(model) ? model : '';
}

// The point of a `main-context: <tokens>` line, or the second value of `<tokens> / <tokens>`; null when the line is
// absent or invalid. A pair must ascend.
function mainValue(contract) {
  const m = String(contract || '').match(MAIN_LINE);
  const parts = m ? m[1].split('/').map(parseTokens) : [];
  if (!parts.length || parts.length > 2 || !parts.every((n) => n > 0)) return null;
  return parts.length === 1 || parts[1] >= parts[0] ? parts[parts.length - 1] : null;
}

// The subagent backstop for a model id (e.g. `claude-opus-4-5`): the first `<model> <tokens>` item whose name the id
// contains, else the bare value, else the default. No contract text or an invalid line gives the default.
function readBudget(contract, model) {
  const v = budgetValue(contract);
  if (!v) return DEFAULT_BUDGET;
  const id = String(model || '').toLowerCase();
  const hit = id ? v.models.find((x) => id.includes(x.name)) : null;
  return hit ? hit.tokens : v.all > 0 ? v.all : DEFAULT_BUDGET;
}

// The backstop as the orchestrator rules state it: `200k`, or `150k for opus, 100k for sonnet, 100k otherwise`.
function describeBudget(contract) {
  const v = budgetValue(contract);
  if (!v || !v.models.length) return formatK(readBudget(contract));
  return v.models.map((x) => `${formatK(x.tokens)} for ${x.name}`)
    .concat(`${formatK(v.all > 0 ? v.all : DEFAULT_BUDGET)} otherwise`).join(', ');
}

// The main-context point; no contract text or no valid line gives the default.
function readMainPoint(contract) {
  return mainValue(contract) || DEFAULT_MAIN;
}

const DIRECTION_LINE = /^direction-document:[ \t]*([^\r\n#]*)/m;

// `direction-document: <path>`: the document that sets the project's direction, relative to the project root, with
// forward slashes; '' when the line is absent, `none` or invalid (empty, absolute, outside the project, or with a
// character no file name takes).
function readDirectionDocument(contract) {
  const m = String(contract || '').match(DIRECTION_LINE);
  const doc = path.posix.normalize(m ? m[1].trim().replace(/\\/g, '/') : '');
  return doc === 'none' || /^\.\.?(\/|$)|^\/|\/$|[:*?"<>|`]/.test(doc) ? '' : doc;
}

// Number and direction-document lines that are present but invalid (their default applies), each as written, trimmed.
function invalidNumberLines(contract) {
  const text = String(contract || '');
  const bad = [];
  const b = text.match(BUDGET_LINE);
  if (b && !budgetValue(text)) bad.push(b[0].trim());
  const m = text.match(MAIN_LINE);
  if (m && !mainValue(text)) bad.push(m[0].trim());
  const a = text.match(AGENT_MODEL_LINE);
  if (a && !agentModelValue(text)) bad.push(a[0].trim());
  const d = text.match(DIRECTION_LINE);
  if (d && d[1].trim() !== 'none' && !readDirectionDocument(text)) bad.push(d[0].trim());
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
        `until ${initName} creates a contract.`,
      user: '',
    };
  }
  const file = contractFile(projectDir);
  const contract = readContract(projectDir);
  const slash = (p) => p.split(path.sep).join('/');
  const values = {
    'context-budget': describeBudget(contract),
    'main-hard': formatK(readMainPoint(contract)),
    'contract-path': path.join(projectDir, file),
    'state-dir': slash(path.dirname(CONTRACT)),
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
    notices.push(`Contract at the 3.x path ${slash(file)}: run ${initName} to migrate it to ${slash(CONTRACT)}.`);
  }
  if (!contract.trim()) notices.push(`Contract ${slash(file)} is empty or unreadable: the engine runs on its defaults; ` +
    `run ${initName} to review it.`);
  for (const line of invalidNumberLines(contract)) notices.push(`Contract line ignored, invalid value (the default applies): ${line}`);
  const user = notices.join('\n');
  return { context: rules.trimEnd() + '\n' + (user ? `\n${user}\n` : ''), user };
}

// Each adapter supplies the latest input measurement and the last level sent in this context (`sent`).
// - Subagent levels: one per EARLY_SHARES point, then the backstop, then one per BUDGET_REPEAT_STEP. A measurement past
//   several points yields only the latest.
// - Main levels: 0 said to a present user, 1 said for an absent user or for both cases. After 1 nothing follows.
// `silentMs` returns the time since the user's last message, null when unknown. It is called only when a main notice
// may be due, because finding that message can mean reading the transcript.
function contextNotice(contract, tokens, isAgent, model, sent = -1, silentMs = () => null) {
  if (!Number.isSafeInteger(tokens) || tokens <= 0) return null;
  const k = formatK;
  if (isAgent) {
    const budget = readBudget(contract, model);
    const backstop = EARLY_SHARES.length;
    const level = tokens < budget
      ? EARLY_SHARES.filter((share) => tokens >= budget * share).length - 1
      : backstop + Math.floor((tokens - budget) / BUDGET_REPEAT_STEP);
    if (level <= sent) return null;
    // A prefix of their own, so that neither the agent nor a project rule takes a note for the backstop.
    if (level < backstop) {
      const [share, advice] = [
        ['half', 'Finish the brief\'s items already started, read only what they need and open no side topics.'],
        ['three quarters', 'Close what is started and begin no new item; if the rest is clearly more than the budget ' +
          'leaves, return `Status: partial` with a handover of what is left.'],
      ][level];
      return {
        level,
        context: `Context note: ~${k(tokens)} tokens, ${share} of your ~${k(budget)} budget; not a stop signal. ${advice} ` +
          'Do not cut checks or tests the brief requires to save tokens (helio-protocol, Budget).',
        user: '',
      };
    }
    if (sent >= backstop) return {
      level,
      context: `Context budget: ~${k(tokens)} tokens, past the ~${k(budget)} backstop, and the earlier estimate was ` +
        'missed. Close the coherent piece you are in and return `Status: partial` with the rest, however little seems ' +
        'left (helio-protocol, Budget).',
      user: '',
    };
    return {
      level,
      context: `Context budget: ~${k(tokens)} tokens, past the ~${k(budget)} backstop. Estimate what is left: up to ` +
        'about 15 turns, finish it; more, close the coherent piece you are in and return `Status: partial` with the ' +
        'rest (helio-protocol, Budget).',
      user: '',
    };
  }

  const point = readMainPoint(contract);
  if (tokens < point || sent >= 1) return null;
  const silent = silentMs();
  const away = silent !== null && silent >= USER_SILENT_MS;
  if (sent === 0 && !away) return null;
  const head = `Main context: ~${k(tokens)} tokens, past the ~${k(point)} point`;
  const minutes = (ms) => Math.floor(ms / 60000);
  const mention = 'mention it once, in one sentence, and work on';
  const close = 'finish the current topic, close through `helio-end` and start no further queue item';
  if (away) return {
    level: 1,
    context: `${head}. The user has been silent for ${minutes(silent)} minutes: ${close}.`,
    user: `${head}; finishing the current topic and closing the session.`,
  };
  if (silent !== null) return {
    level: 0,
    context: `${head}. The user is present: ${mention}.`,
    user: `${head}.`,
  };
  return {
    level: 1,
    context: `${head}. If the user wrote within the last ${minutes(USER_SILENT_MS)} minutes, ${mention}; otherwise ${close}.`,
    user: `${head}.`,
  };
}

function unfenced(text) {
  return text.trim().replace(/^```[^\n]*\n|\n```$/g, '').trim();
}

// Whether the text is only the line of an agent that waits for its own background command:
// `Status: waiting — <what runs>`. It is not a report.
function isWaiting(text) {
  return typeof text === 'string' &&
    /^[*_]*Status[*_]*:[*_]*[ \t]*waiting[*_]*[ \t]*[—–:-][ \t]*\S[^\n]*$/i.test(unfenced(text));
}

// Why a return must be corrected; '' when it passes, as a waiting line does. `checkLength` false judges the fields only.
function returnReason(text, checkLength = true) {
  if (isWaiting(text)) return '';
  const out = [];
  const body = unfenced(text);
  if (checkLength && body.length > RETURN_REJECT_CHARS) {
    out.push(`${body.length} characters (target ${RETURN_MAX_CHARS}, rejected above ${RETURN_REJECT_CHARS})`);
  }
  const missing = RETURN_FIELDS.filter((f) => !new RegExp(`^\\s*[*_]*${f}[*_]*:`, 'mi').test(body));
  if (missing.length) out.push(`missing fields: ${missing.join(', ')} (write "none" when empty)`);
  if (!out.length) return '';
  return `Return format (helio-protocol, Return): ${out.join('; ')}. Return again in the fixed skeleton, every ` +
    'field present, within the target; leave out file lists, path:line citations and process narration, and put ' +
    'only what the next step needs into a details file.';
}

module.exports = {
  DEFAULT_BUDGET, DEFAULT_MAIN, BUDGET_REPEAT_STEP, EARLY_SHARES, USER_SILENT_MS, STATE_MAX_AGE_MS,
  STATE_DIR, CONTRACT, CONTRACT_3X, LEGACY_NOTES, RETURN_MAX_LINES, RETURN_MAX_CHARS,
  RETURN_REJECT_CHARS, RETURN_FIELDS, WAITING_HINT, ENGINE_AGENTS,
  readInput, startDir, findProjectDir, findLegacyDir, contractFile, readContract, parseTokens, readBudget,
  describeBudget, readAgentModel, CALL_MODELS, readCallModel, readMainPoint, readDirectionDocument, invalidNumberLines,
  readOnEdit, formatK, startup, contextNotice, isWaiting, returnReason,
};
