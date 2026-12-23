'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const c = require('./common');
const { tiers, aliasOf } = require('./codex-agents');

const home = process.env.CODEX_HOME || path.join(os.homedir(), '.codex');
const stateDir = path.join(home, 'heliotrop-context');
const hash = value => crypto.createHash('sha256').update(value).digest('hex');
const present = value => typeof value === 'string' && value.trim().length > 0;
const transcript = input => present(input.transcript_path) ? hash(input.transcript_path) : null;
const LOCK_MAX_AGE_MS = 60 * 60 * 1000;

function prune() {
  for (const name of fs.readdirSync(stateDir)) {
    if (!/^[a-f0-9]{64}\.json$/.test(name)) continue;
    const file = path.join(stateDir, name);
    try {
      if (Date.now() - fs.statSync(file).mtimeMs > c.STATE_MAX_AGE_MS) fs.unlinkSync(file);
    } catch { /* concurrent cleanup */ }
  }
}

function recoverLock(lock) {
  const guard = lock + '.reap';
  try {
    fs.closeSync(fs.openSync(guard, 'wx'));
  } catch (e) {
    if (e.code === 'EEXIST') return;
    throw e;
  }
  try {
    const stat = fs.lstatSync(lock, { throwIfNoEntry: false });
    if (!stat?.isFile() || Date.now() - stat.mtimeMs < LOCK_MAX_AGE_MS) return;
    const owner = fs.readFileSync(lock, 'utf8').trim();
    if (owner) {
      const pid = Number(owner);
      if (!Number.isSafeInteger(pid) || pid <= 0) return;
      try {
        process.kill(pid, 0);
        return;
      } catch (e) {
        if (e.code !== 'ESRCH') return;
      }
    }
    const current = fs.lstatSync(lock, { throwIfNoEntry: false });
    if (current?.ino === stat.ino && current.mtimeMs === stat.mtimeMs) fs.unlinkSync(lock);
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
  } finally {
    fs.unlinkSync(guard);
  }
}

// Parent and children share session_id. Serialize just the small read/modify/write,
// never the project check or transcript copy. A missed measurement must not be replayed.
function session(input, project, update) {
  if (!present(input.session_id) || !path.isAbsolute(home)) return;
  fs.mkdirSync(stateDir, { recursive: true, mode: 0o700 });
  const file = path.join(stateDir, hash(JSON.stringify([project, input.session_id])) + '.json');
  const lock = file + '.lock';
  const until = Date.now() + 1500;
  let fd;
  for (;;) {
    try {
      fd = fs.openSync(lock, 'wx', 0o600);
      break;
    } catch (e) {
      if (e.code !== 'EEXIST' || Date.now() >= until) throw e;
      recoverLock(lock);
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10);
    }
  }
  try {
    fs.writeFileSync(fd, String(process.pid));
    let data;
    try { data = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { /* new session */ }
    if (input.hook_event_name === 'SessionStart') {
      prune();
      if (data && input.source === 'compact') compact(data, input);
      else {
        const resume = data && input.source === 'resume';
        const root = input.agent_id || input.agent_type ? data?.root : transcript(input);
        data = { root, roles: resume ? data.roles : {}, threads: {} };
      }
    }
    if (input.hook_event_name === 'PostToolUse' && input.tool_name === 'spawn_agent') {
      data = rememberRole(data, input);
    }
    if (!data) return;
    const result = update(data);
    fs.writeFileSync(file + '.new', JSON.stringify(data), { mode: 0o600 });
    fs.renameSync(file + '.new', file);
    return result;
  } finally {
    fs.closeSync(fd);
    fs.unlinkSync(lock);
  }
}

function spawnAlias(role, input) {
  const table = tiers(path.resolve(__dirname, '..'));
  if (!table) return '';
  const matches = Object.entries(table.tiers).filter(([, entry]) => {
    if (input.model != null || input.reasoning_effort != null) {
      return input.model === entry.model && input.reasoning_effort === entry.effort &&
        (input.agent_type == null || input.agent_type === 'heliotrop-' + role + '-' + entry.tier);
    }
    return input.agent_type === 'heliotrop-' + role + '-' + entry.tier;
  });
  return matches.length === 1 ? matches[0][0] : '';
}

// A marked, successful spawn can establish the agent even if the host omitted SessionStart.
function rememberRole(data, input) {
  const message = input.tool_input?.message;
  let response = input.tool_response;
  if (typeof response === 'string') {
    try { response = JSON.parse(response); } catch { return data; }
  }
  if (!present(response?.agent_id) || response.error || response.success === false) return data;
  const key = hash(response.agent_id);
  const marker = typeof message === 'string' && /^HELIOTROP_ROLE=([a-z-]+)\r?(?:\n|$)/.exec(message);
  if (marker && c.ENGINE_AGENTS.includes(marker[1])) {
    data ||= { root: null, roles: {}, threads: {} };
    data.roles[key] = { role: marker[1], alias: spawnAlias(marker[1], input.tool_input) };
  } else if (data) {
    delete data.roles[key];
  }
  return data;
}

function knownAgent(data, input) {
  return present(input.agent_id) && !!data.roles[hash(input.agent_id)];
}

function identity(data, input, compacting = false) {
  if (present(input.agent_id)) return hash(input.agent_id);
  const file = transcript(input);
  if (!file || input.agent_type) return null;
  if (file === data.root) {
    const shared = Object.entries(data.threads).some(([id, thread]) =>
      id !== 'root' && thread.file === file && (compacting || thread.turn === input.turn_id));
    return shared ? null : 'root';
  }
  // PostToolUse may omit the child id. Use only a distinct, unambiguous
  // transcript already linked to a model request in this turn.
  const matches = Object.keys(data.threads).filter(key => data.threads[key].file === file);
  return matches.length === 1 ? matches[0] : null;
}

function compact(data, input) {
  const id = identity(data, input, true);
  const thread = id && data.threads[id];
  if (!thread) return;
  delete thread.latest;
  delete thread.level;
}

function record(data, input) {
  const id = identity(data, input);
  if (!id) {
    for (const thread of Object.values(data.threads)) delete thread.latest;
    return;
  }
  const thread = data.threads[id] ||= {};
  thread.file = transcript(input);
  thread.turn = input.turn_id;
  delete thread.latest;
  const tokens = input.token_usage?.input_tokens;
  if (input.status !== 'completed' || !present(input.turn_id) ||
      !Number.isSafeInteger(tokens) || tokens <= 0) return;
  thread.latest = { turn: input.turn_id, tokens, model: input.model };
}

function notice(data, input, contract) {
  const id = identity(data, input);
  const thread = data.threads[id];
  const latest = thread?.latest;
  if (!latest || latest.turn !== input.turn_id || (id !== 'root' && !data.roles[id])) return;
  if (thread.file && transcript(input) && thread.file !== transcript(input)) return;
  // Two tiers can share a model. Only explicit spawn metadata distinguishes them.
  const table = tiers(path.resolve(__dirname, '..'));
  const selected = data.roles[id]?.alias;
  const alias = selected && present(latest.model) && table?.tiers[selected]?.model === latest.model
    ? selected : aliasOf(table, latest.model);
  const result = c.contextNotice(contract, latest.tokens, id !== 'root', alias ? latest.model + ' ' + alias : latest.model, thread.level);
  if (result) thread.level = result.level;
  return result;
}

// True the first time a known agent's report is held against its length, false afterwards.
function firstLengthRejection(data, input) {
  const role = present(input.agent_id) && data.roles[hash(input.agent_id)];
  if (!role || role.longRejected) return false;
  role.longRejected = true;
  return true;
}

// Never infer sibling files from the transcript format or the directory layout.
function archive(input, child) {
  const file = child ? input.agent_transcript_path : input.transcript_path;
  if (!present(file) || !path.isAbsolute(file) || !path.isAbsolute(home)) return;
  try {
    if (!fs.lstatSync(file).isFile()) return;
    const dir = path.join(home, 'heliotrop-archive');
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    const target = path.join(dir, hash(JSON.stringify([input.session_id, input.agent_id, file])) + '.jsonl');
    const tmp = target + '.' + crypto.randomUUID();
    fs.copyFileSync(file, tmp, fs.constants.COPYFILE_EXCL);
    fs.renameSync(tmp, target);
  } catch { /* Archiving is best effort, independent of report validation. */ }
}

module.exports = { home, session, knownAgent, firstLengthRejection, compact, record, notice, archive };
