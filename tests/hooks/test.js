// Smoke test for the engine hooks on synthetic input: never touches a live session.
// Usage: node tests/hooks/test.js   (exit code 0 = all checks pass)
// Creates its fixtures in a fresh folder under os.tmpdir(), points TEMP/TMP (and the home folder) there and deletes it
// at the end. The numbers come from hooks/common.js, the single source; only deliberate overrides are written here.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const HOOKS = path.resolve(__dirname, '..', '..', 'plugins', 'heliotrop', 'hooks');
const REPO = path.resolve(__dirname, '..', '..');
const common = require(path.join(HOOKS, 'common.js'));
const {
  DEFAULT_BUDGET, DEFAULT_MAIN_NOTICE, DEFAULT_MAIN_HARD, MAIN_REMIND_STEP, WARN_AT, REMIND_EVERY, formatK: K,
} = common;

const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), 'heliotrop-hooks-test-'));
const TMP = path.join(ROOT, 'tmp');
const HOME = path.join(ROOT, 'home');
const STATE = path.join(TMP, 'heliotrop-context-budget');
const W = path.join(ROOT, 'work');
const bareDir = path.join(W, 'nocontract'); // no contract, no notes
const legacyDir = path.join(W, 'legacy'); // 2.x notes only
const plainDir = path.join(W, 'plain'); // contract without overrides: the defaults apply
const notesDir = path.join(W, 'withcontract'); // contract with overrides
const deepDir = path.join(notesDir, 'src', 'deep'); // subdirectory of a project
const editDir = path.join(W, 'edit'); // contract with an on-edit check
const CONTRACT_TEXT = '# Project contract\nWe ship on Fridays.\ncontext-budget: 50k\nmain-context: 120k / 180k\n';

// Writes the canonical contract unless a fallback path is supplied.
function writeContract(dir, text, rel) {
  const f = path.join(dir, rel || common.CONTRACT);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, text);
}
fs.mkdirSync(TMP, { recursive: true });
fs.mkdirSync(HOME, { recursive: true });
fs.mkdirSync(bareDir, { recursive: true });
fs.mkdirSync(deepDir, { recursive: true });
writeContract(legacyDir, '# Project notes\ncontext-budget: 50k\non-edit: exit 1\n', common.LEGACY_NOTES);
writeContract(plainDir, '# Project contract\n');
writeContract(notesDir, CONTRACT_TEXT);
const failingCommand = 'echo {file}; exit 1';
writeContract(editDir, `# Project contract\non-edit: ${failingCommand}\n`);

const env = Object.assign({}, process.env, {
  TEMP: TMP, TMP, TMPDIR: TMP, HOME, USERPROFILE: HOME, CODEX_HOME: path.join(HOME, '.codex'),
});
delete env.CLAUDE_PROJECT_DIR;
delete env.CLAUDE_PLUGIN_ROOT;

function runScript(script, input, args = [], extraEnv, cwd) {
  const r = spawnSync(process.execPath, [script, ...args], {
    input: JSON.stringify(input), env: Object.assign({}, env, extraEnv || {}), cwd, encoding: 'utf8', timeout: 15000,
  });
  return { code: r.status, out: r.stdout || '', err: r.stderr || r.error?.message || '' };
}

function run(hook, input, extraEnv) {
  return runScript(path.join(HOOKS, hook), input, [], extraEnv);
}

function approval(action, project, command, hooks = HOOKS) {
  return runScript(path.join(hooks, 'on-edit.js'), undefined, [action, project, ...(command ? [command] : [])]);
}

function usage(tokens) {
  return { input_tokens: 10, cache_creation_input_tokens: 0, cache_read_input_tokens: tokens - 10, output_tokens: 5000 };
}
function entry(u, side) { return JSON.stringify({ type: 'assistant', isSidechain: !!side, message: { role: 'assistant', usage: u } }); }
function writeTranscript(f, lines) { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, lines.join('\n') + '\n'); }

const results = [];
function check(name, cond, evidence) { results.push({ ok: !!cond, line: `${cond ? 'PASS' : 'FAIL'} ${name} :: ${evidence}` }); }
function parse(o) { try { return JSON.parse(o); } catch (e) { return null; } }
function ctx(j) { return (j && j.hookSpecificOutput && j.hookSpecificOutput.additionalContext) || ''; }
function lens(j) { return j ? `model=${ctx(j).length} user=${(j.systemMessage || '').length}` : ''; }
function readJson(f) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return null; } }
const silent = (r) => r.out === '' && r.err === '' && r.code === 0;
const cleanJson = (r) => r.code === 0 && !r.err ? parse(r.out) : null;

// The build's agent-tiers.json, for tests that assemble a plugin directory by hand.
function writeTiers(plugin) {
  const tiers = readJson(path.join(REPO, 'adapters', 'codex', 'agent-models.json'));
  const roles = {};
  for (const name of fs.readdirSync(path.join(path.dirname(HOOKS), 'agents'))) {
    roles[name.replace(/\.md$/, '')] = /^model: (\S+)$/m.exec(fs.readFileSync(path.join(path.dirname(HOOKS), 'agents', name), 'utf8'))[1];
  }
  fs.writeFileSync(path.join(plugin, 'agent-tiers.json'), JSON.stringify({ tiers, roles }));
}

function codexTests() {
  const adapter = path.join(REPO, 'adapters', 'codex', 'hooks');
  const shared = path.dirname(HOOKS);
  const plugin = path.join(ROOT, 'Codex wtyczka żółć');
  const scripts = path.join(plugin, 'hooks');
  fs.cpSync(adapter, scripts, { recursive: true });
  writeTiers(plugin);
  for (const name of ['common.js', 'on-edit.js']) fs.copyFileSync(path.join(HOOKS, name), path.join(scripts, name));
  for (const [source, target] of [['core', 'core'], ['agents', 'roles'], ['skills', 'skills']]) {
    fs.cpSync(path.join(shared, source), path.join(plugin, target), { recursive: true });
  }
  const config = readJson(path.join(scripts, 'hooks.json'));
  for (const name of ['SessionStart', 'PostModelRequest', 'PostCompact', 'PostToolUse', 'SubagentStop', 'Stop']) {
    const handler = config?.hooks?.[name]?.flatMap((group) => group.hooks)
      .find((hook) => hook.command?.includes('codex-dispatch.js'));
    check(`Codex registers ${name} with the relocated handler`, handler?.type === 'command' &&
      handler.command.includes('${PLUGIN_ROOT}/hooks/codex-dispatch.js'), handler?.command);
  }
  const archive = path.join(env.CODEX_HOME, 'heliotrop-archive');
  const archived = () => fs.existsSync(archive)
    ? fs.readdirSync(archive).map((name) => fs.readFileSync(path.join(archive, name), 'utf8')).sort() : [];
  const project = path.join(W, 'Codex projekt żółć');
  const cwd = path.join(project, 'sub');
  const trace = path.join(W, 'Codex ślad.jsonl');
  const childA = path.join(W, 'Codex ślad A.jsonl');
  const childB = path.join(W, 'Codex ślad B.jsonl');
  for (const [file, body] of [[trace, 'root'], [childA, 'a'], [childB, 'b']]) fs.writeFileSync(file, body);
  writeContract(project, '# Project contract\nmain-context: 30k / 40k\ncontext-budget: 50k\nagent-model: default opus\n');
  fs.mkdirSync(cwd);
  const event = (hook_event_name, overrides = {}) => runScript(path.join(scripts, 'codex-dispatch.js'), {
    hook_event_name, cwd, session_id: 'codex-session', transcript_path: trace, ...overrides,
  });
  const start = (source, overrides) => event('SessionStart', { source, ...overrides });
  const post = (turn_id, overrides) => event('PostToolUse', { turn_id, tool_name: 'read_file', ...overrides });
  const model = (turn_id, input_tokens, overrides) => event('PostModelRequest', {
    turn_id, status: 'completed', ...(input_tokens === undefined ? {} : { token_usage: { input_tokens, output_tokens: 80000 } }),
    ...overrides,
  });
  let r = start('startup', { cwd: bareDir });
  check('Codex startup without contract is silent and creates no state', silent(r) && !fs.existsSync(env.CODEX_HOME), r.err);
  r = start('startup', { cwd: legacyDir });
  check('Codex legacy project notes use the Codex init name', /migrated with \$helio-init/.test(ctx(cleanJson(r))), r.out);
  const fallback = path.join(W, 'Codex fallback');
  writeContract(fallback, CONTRACT_TEXT, common.CONTRACT_3X);
  r = start('resume', { cwd: fallback });
  const jf = cleanJson(r);
  check('Codex resume with a 3.x fallback injects its path and migration advice',
    ctx(jf).includes(path.join(fallback, common.CONTRACT_3X)) && jf?.systemMessage?.includes('the 3.x path') &&
    jf.systemMessage.includes('$helio-init'), r.err || jf?.systemMessage);
  for (const source of ['startup', 'resume']) {
    r = start(source);
    const j = cleanJson(r);
    const context = ctx(j);
    check(`Codex ${source} injects canonical contract, resolved core and per-agent brief paths`,
      j?.hookSpecificOutput?.hookEventName === 'SessionStart' && context.includes(path.join(project, common.CONTRACT)) &&
      context.includes(path.join(plugin, 'core', 'working.md')) && context.includes('HELIOTROP_ROLE=<role>') &&
      context.includes(path.join(plugin, 'roles', '<role>.md')) &&
      context.includes(path.join(plugin, 'skills', 'helio-protocol', 'SKILL.md')) && !context.includes('{{'), r.err || context.length);
    check(`Codex ${source} no longer warns that model overrides are unsupported and preserves permissions`,
      !/Claude Code/.test(j?.systemMessage || '') && !/only in Claude Code/.test(context) &&
      !('permissionDecision' in j.hookSpecificOutput) &&
      !('updatedInput' in j.hookSpecificOutput), j?.systemMessage || r.err);
  }
  r = post('early');
  check('Codex tool without a model measurement is silent', silent(r), r.out || r.err);
  r = model('main', 35000);
  check('Codex model measurement is diagnostic only', silent(r), r.out || r.err);
  r = post('different-turn');
  check('Codex ignores a measurement from a different turn', silent(r), r.out || r.err);
  r = post('main');
  check('Codex shares main threshold logic using input alone', /notice point/.test(ctx(cleanJson(r))) &&
    /~35k tokens/.test(ctx(cleanJson(r))), r.out || r.err);
  model('main', 35000);
  r = post('main');
  check('Codex repeated request and tool do not replay a notice', silent(r), r.out || r.err);
  model('retry', 85000);
  let invalidation = model('retry', undefined);
  r = post('retry');
  check('Codex missing usage invalidates the previously sampled context', silent(invalidation) && silent(r), r.out || r.err);
  model('retry', 85000);
  invalidation = model('retry', 85000, { status: 'failed' });
  r = post('retry');
  check('Codex a failed retry invalidates the previously sampled context', silent(invalidation) && silent(r), r.out || r.err);
  model('retry', 85000);
  model('retry', 22000);
  r = post('retry');
  check('Codex latest delivered request replaces the older sample without summing usage', silent(r), r.out || r.err);

  const a = { agent_id: 'a', transcript_path: childA };
  const b = { agent_id: 'b', transcript_path: childB };
  const spawn = (agent_id, message, encoded = false) => {
    const tool_response = { agent_id };
    return post('spawn', { tool_name: 'spawn_agent', tool_input: { message }, tool_response: encoded ? JSON.stringify(tool_response) : tool_response });
  };
  for (const [id, brief, encoded] of [
    ['a', 'HELIOTROP_ROLE=reviewer\nRead protocol', false],
    ['b', 'HELIOTROP_ROLE=researcher\r\nRead protocol', true],
    ['unrelated', 'Please review this.\nHELIOTROP_ROLE=reviewer', false],
  ]) {
    r = spawn(id, brief, encoded);
    check(`Codex native spawn ${id} does not alter tool input or permissions`, silent(r), r.out || r.err);
  }
  model('parallel', 45000, a);
  model('parallel', 51000, b);
  model('parallel', 45000);
  r = post('parallel', { transcript_path: childA });
  check('Codex attributes agent A by its distinct measured transcript', /~45k tokens of the ~50k/.test(ctx(cleanJson(r))), r.out || r.err);
  r = post('parallel', b);
  check('Codex independently attributes agent B by id in the same session and turn',
    /~51k tokens, past the ~50k/.test(ctx(cleanJson(r))), r.out || r.err);
  r = post('parallel');
  check('Codex independently attributes the parent in the same session and turn', /Main context: ~45k/.test(ctx(cleanJson(r))), r.out || r.err);
  r = post('parallel', a);
  check('Codex agent A notice does not repeat after explicit id attribution', silent(r), r.out || r.err);

  model('child-compact', 55000, a);
  model('child-compact', 61000, b);
  model('child-compact', 100000);
  r = event('PostCompact', a);
  check('Codex child PostCompact is silent', silent(r), r.out || r.err);
  r = post('child-compact', a);
  check('Codex child PostCompact discards that child measurement', silent(r), r.out || r.err);
  r = post('child-compact', b);
  check('Codex child PostCompact preserves the other child measurement', /~61k tokens/.test(ctx(cleanJson(r))), r.out || r.err);
  r = post('child-compact');
  check('Codex child PostCompact preserves the parent measurement', /Main context: ~100k/.test(ctx(cleanJson(r))), r.out || r.err);
  model('child-compact', 45000, a);
  r = post('child-compact', a);
  check('Codex child PostCompact resets that child notice level and retains its role', /~45k tokens/.test(ctx(cleanJson(r))), r.out || r.err);

  const unrelated = { agent_id: 'unrelated', transcript_path: trace };
  model('shared', 500000);
  model('shared', 120000, unrelated);
  r = post('shared');
  check('Codex shared transcript without agent id is ambiguous', silent(r), r.out || r.err);
  r = post('shared', unrelated);
  check('Codex leaves unmarked native agents alone', silent(r), r.out || r.err);
  r = event('PostCompact');
  check('Codex shared transcript leaves ambiguous compaction silent', silent(r), r.out || r.err);
  model('child-detached', 120000, { ...unrelated, transcript_path: path.join(W, 'unrelated.jsonl') });
  r = event('PostCompact');
  check('Codex PostCompact is silent', silent(r), r.out || r.err);
  r = post('shared');
  check('Codex PostCompact discards measurements', silent(r), r.out || r.err);
  model('compacted', 35000);
  r = post('compacted');
  check('Codex PostCompact resets main notice levels', /notice point/.test(ctx(cleanJson(r))), r.out || r.err);
  model('compacted', 45000, a);
  r = post('compacted', a);
  check('Codex parent PostCompact preserves the child notice level', silent(r), r.out || r.err);
  model('compacted', 51000, a);
  r = post('compacted', a);
  check('Codex parent PostCompact retains child role attribution', /~51k tokens, past the ~50k/.test(ctx(cleanJson(r))), r.out || r.err);
  r = start('compact');
  check('Codex compact SessionStart reinjects rules', ctx(cleanJson(r)).includes(path.join(project, common.CONTRACT)), r.err || r.out.length);

  const good = common.RETURN_FIELDS.map((field) => `${field}: none`).join('\n');
  const ago = 'Status: done';
  const substop = (overrides = {}) => event('SubagentStop', {
    ...a, transcript_path: trace, stop_hook_active: false, last_assistant_message: ago, ...overrides,
  });
  r = substop();
  check('Codex checks missing report fields after compaction and without a child transcript',
    cleanJson(r)?.decision === 'block' && /missing fields/.test(cleanJson(r)?.reason) && archived().length === 0, r.out || r.err);
  const stateDir = path.join(env.CODEX_HOME, 'heliotrop-context');
  const stateName = fs.readdirSync(stateDir).find((name) => {
    const data = readJson(path.join(stateDir, name));
    return data && data.roles && Object.keys(data.roles).length === 2;
  });
  if (stateName) {
    const lock = path.join(stateDir, stateName + '.lock');
    fs.writeFileSync(lock, '');
    const old = new Date(Date.now() - 60 * 60 * 1000);
    fs.utimesSync(lock, old, old);
    r = substop();
    check('Codex report validation recovers after a stale session lock', cleanJson(r)?.decision === 'block' &&
      !fs.existsSync(lock), r.out || r.err);
    fs.rmSync(lock, { force: true });
  } else {
    check('Codex report validation recovers after a stale session lock', false, 'no persisted roles to exercise');
  }
  for (const [label, body, problem] of [
    ['lines', good + '\n' + Array(common.RETURN_MAX_LINES).fill('extra').join('\n'), /lines \(max/],
    ['characters', good.replace('Status: none', 'Status: ' + 'x'.repeat(common.RETURN_MAX_CHARS)), /characters \(max/],
  ]) {
    r = substop({ last_assistant_message: body });
    check(`Codex corrects too many report ${label}`, cleanJson(r)?.decision === 'block' && problem.test(cleanJson(r)?.reason), r.out || r.err);
  }
  for (const [label, overrides] of [
    ['good report', { last_assistant_message: good }],
    ['correction retry', { stop_hook_active: true }],
    ['missing retry flag', { stop_hook_active: undefined }],
    ['missing message', { last_assistant_message: undefined }],
    ['unrelated agent', { ...unrelated, agent_transcript_path: childB }],
  ]) {
    r = substop(overrides);
    check(`Codex allows ${label}`, silent(r) && archived().length === 0, r.out || r.err);
  }
  r = event('Stop', { transcript_path: undefined });
  check('Codex Stop without an available transcript is silent', silent(r) && archived().length === 0, r.out || r.err);
  r = event('Stop');
  check('Codex Stop archives the supplied main transcript only', silent(r) && archived().join(',') === 'root', archived());
  fs.writeFileSync(trace, 'root updated');
  r = event('Stop');
  check('Codex repeated Stop replaces the saved transcript in place', silent(r) && archived().join(',') === 'root updated', archived());
  r = substop({ agent_transcript_path: childA, stop_hook_active: true });
  check('Codex SubagentStop archives the supplied child transcript in the Codex home',
    silent(r) && archived().join(',') === 'a,root updated' && !fs.existsSync(path.join(HOME, '.claude', 'heliotrop-archive')), archived());

  const add = 'nowy żółć.txt';
  const update = 'update.txt';
  const move = 'moved.txt';
  for (const name of [add, update, move, 'source.txt', 'deleted.txt']) fs.writeFileSync(path.join(cwd, name), 'fixture');
  fs.writeFileSync(path.join(W, 'outside.txt'), 'outside');
  const command = process.platform === 'win32'
    ? 'Add-Content -LiteralPath received.txt -Encoding UTF8 -Value {file}; exit 1'
    : "printf '%s\\n' \"$ON_EDIT_FILE\" >> received.txt; exit 1";
  writeContract(project, `# Project contract\non-edit: ${command}\n`);
  const patch = ['*** Begin Patch', `*** Add File: ${add}`, '+content',
    `*** Update File: ${update}`, '@@', '-old', '+changed',
    `*** Update File: ${update}`, '@@', '-changed', '+new',
    '*** Update File: source.txt', `*** Move to: ${move}`, '@@', '-old', '+new',
    '*** Delete File: deleted.txt', '*** Add File: ../../outside.txt', '+content',
    '*** Add File: nonexistent.txt', '+content', '*** End Patch'].join('\r\n');
  const receive = path.join(project, 'received.txt');
  const edit = (tool_response, overrides) => post('patch', {
    tool_name: 'apply_patch', tool_input: { command: patch }, tool_response, ...overrides,
  });
  r = edit('Success. Updated the following files:\nA nowy żółć.txt');
  check('Codex apply_patch without command trust has no execution side effect', /require local approval/.test(ctx(cleanJson(r))) &&
    !fs.existsSync(receive), r.out || r.err);
  r = approval('trust', project, command);
  check('Codex uses the same local approval CLI as Claude', silent(r), r.err);
  const response = { output: 'Success. Updated the following files:\nA nowy żółć.txt', metadata: { exit_code: 0 } };
  for (const [label, result, overrides] of [
    ['failed patch', { ...response, metadata: { exit_code: 1 } }, {}],
    ['missing tool response', undefined, {}],
    ['unstructured patch', response, { tool_input: { command: 'plain text' } }],
    ['shell edit', response, { tool_name: 'shell_command' }],
  ]) {
    r = edit(result, overrides);
    check(`Codex on-edit ignores ${label}`, silent(r) && !fs.existsSync(receive), r.out || r.err);
  }
  r = edit(JSON.stringify(response));
  const paths = fs.existsSync(receive) ? fs.readFileSync(receive, 'utf8').replace(/^\uFEFF/, '').trimEnd().split(/\r?\n/) : [];
  check('Codex successful patch checks unique additions, updates and move destinations only',
    JSON.stringify(paths) === JSON.stringify([add, update, move].map((file) => path.join(cwd, file))) &&
    (ctx(cleanJson(r)).match(/On-edit check failed for /g) || []).length === 3, paths);
  r = approval('revoke', project, undefined, scripts);
  check('Codex staged CLI revokes the approval made through the shared Claude CLI', silent(r), r.err);
  r = edit(response);
  check('Codex patch skips checks after shared approval is revoked', /require local approval/.test(ctx(cleanJson(r))), r.out || r.err);
  r = start('resume');
  check('Codex same-session resume retains the role established by the spawn', cleanJson(r) && cleanJson(substop())?.decision === 'block',
    r.err || r.out.length);
  codexAgentTests();
}

function codexAgentTests() {
  const { agentToml, MARKER } = require(path.join(REPO, 'scripts', 'codex-agents.js'));
  const { sync } = require(path.join(REPO, 'adapters', 'codex', 'hooks', 'codex-agents.js'));
  const out = path.join(ROOT, 'stage-out');
  fs.mkdirSync(out);
  const staged = spawnSync('node', [path.join(REPO, 'scripts', 'stage.js'), path.join(out, 'stage')], { encoding: 'utf8' });
  const plugin = path.join(out, 'stage', 'codex', 'plugins', 'heliotrop');
  const pkg = path.join(plugin, 'agents');
  const names = fs.existsSync(pkg) ? fs.readdirSync(pkg).sort() : [];
  const tierTable = { light: ['gpt-6-luna', 'low'], standard: ['gpt-6.2-sol', 'medium'], strong: ['gpt-6.2-sol', 'high'] };
  const roleNames = ['doc-writer', 'implementer', 'researcher', 'reviewer', 'test-writer', 'verifier'];
  check('Codex staging yields 18 role TOMLs (3 tier variants per role), none unsuffixed',
    staged.status === 0 && names.length === 18 && names.every(n => /-(light|standard|strong)\.toml$/.test(n)), staged.stderr || names);
  const valid = roleNames.every(role => Object.entries(tierTable).every(([tier, [model, effort]]) => {
    const t = fs.existsSync(pkg) && fs.existsSync(path.join(pkg, `heliotrop-${role}-${tier}.toml`)) &&
      fs.readFileSync(path.join(pkg, `heliotrop-${role}-${tier}.toml`), 'utf8');
    return t && t.startsWith(MARKER) && !t.includes('\r') &&
      t.includes(`name = "heliotrop-${role}-${tier}"\n`) && t.includes(`model = "${model}"\n`) &&
      t.includes(`model_reasoning_effort = "${effort}"\n`) && /\ndescription = ".+"\n/.test(t) &&
      /\ndeveloper_instructions = '''\n[\s\S]+helio-protocol[\s\S]*\n'''\n$/.test(t) &&
      (t.match(/'''/g) || []).length === 2;
  }));
  check('Codex role TOMLs carry the tier name, model, effort and structure', valid, names);
  const tiersFile = readJson(path.join(out, 'stage', 'codex', 'plugins', 'heliotrop', 'agent-tiers.json'));
  check('Codex staging ships the tier table and role default aliases',
    tiersFile?.tiers?.opus?.tier === 'strong' && tiersFile.roles.reviewer === 'opus' && tiersFile.roles.researcher === 'haiku', tiersFile);
  const mapOne = { haiku: { tier: 'light', model: 'm', effort: 'low' } };
  let threw = '';
  try { agentToml({ id: 'x', description: 'd', body: 'b', claudeModel: 'mystery', version: '1' }, mapOne); }
  catch (e) { threw = e.message; }
  check('Codex unknown Claude model alias fails the build', /mystery/.test(threw), threw);
  threw = '';
  try { agentToml({ id: 'x', description: 'd', body: "a ''' b", claudeModel: 'haiku', version: '1' }, mapOne); }
  catch (e) { threw = e.message; }
  check('Codex role body with a literal delimiter fails the build', /delimiter/.test(threw), threw);

  const home = path.join(ROOT, 'codex-sync-home');
  const agents = path.join(home, 'agents');
  const snapshot = () => fs.existsSync(agents) ? fs.readdirSync(agents).sort() : [];
  check('Codex agent sync writes all files to an empty home', sync(path.dirname(pkg), home).changed === 18 && snapshot().length === 18, snapshot());
  check('Codex agent sync is idempotent', sync(path.dirname(pkg), home).changed === 0, '');
  const reviewer = path.join(agents, 'heliotrop-reviewer-strong.toml');
  fs.appendFileSync(reviewer, '# local edit\n');
  check('Codex agent sync restores a changed file', sync(path.dirname(pkg), home).changed === 1 &&
    fs.readFileSync(reviewer, 'utf8') === fs.readFileSync(path.join(pkg, 'heliotrop-reviewer-strong.toml'), 'utf8'), '');
  fs.writeFileSync(path.join(agents, 'other.toml'), 'name = "other"\n');
  fs.writeFileSync(path.join(agents, 'heliotrop-x.toml'), 'name = "heliotrop-x"\n');
  fs.writeFileSync(path.join(agents, 'heliotrop-old.toml'), MARKER + '4.0.0\nname = "heliotrop-old"\n');
  fs.writeFileSync(path.join(agents, 'heliotrop-reviewer.toml'), MARKER + '5.0.0\nname = "heliotrop-reviewer"\n');
  sync(path.dirname(pkg), home);
  check('Codex agent sync keeps foreign and unmarked files and removes a marked stale one',
    fs.existsSync(path.join(agents, 'other.toml')) && fs.existsSync(path.join(agents, 'heliotrop-x.toml')) &&
    !fs.existsSync(path.join(agents, 'heliotrop-old.toml')), snapshot());
  check('Codex agent sync removes the marked unsuffixed role file of an earlier install',
    !fs.existsSync(path.join(agents, 'heliotrop-reviewer.toml')) && snapshot().length === 20, snapshot());

  fs.writeFileSync(reviewer, 'name = "mine"\n');
  const kept = sync(path.dirname(pkg), home);
  check('Codex agent sync never overwrites an unmarked file of a packaged name',
    fs.readFileSync(reviewer, 'utf8') === 'name = "mine"\n' && kept.unmanaged.join() === 'heliotrop-reviewer-strong.toml', kept.unmanaged);
  threw = '';
  try { sync(path.dirname(pkg), 'relative-home'); } catch (e) { threw = e.message; }
  check('Codex agent sync rejects a relative home', /relative/.test(threw), threw);

  const project = path.join(W, 'Codex agents project');
  writeContract(project, '# Project contract\nagent-model: default opus\n');
  const fresh = path.join(ROOT, 'codex-fresh-home');
  const startup = (codexHome) => runScript(path.join(plugin, 'hooks', 'codex-dispatch.js'),
    { hook_event_name: 'SessionStart', source: 'startup', cwd: project, session_id: 'agents-s', transcript_path: path.join(W, 'agents-t.jsonl') },
    [], { CODEX_HOME: codexHome });
  let r = startup(fresh);
  const text = ctx(cleanJson(r));
  check('Codex SessionStart installs role agents and reports that they were just installed',
    fs.existsSync(path.join(fresh, 'agents', 'heliotrop-reviewer-strong.toml')) && /just installed/.test(text), r.err || text);
  const limit = readJson(path.join(plugin, 'hooks', 'hooks.json')).hooks.SessionStart[0].hooks[0].additionalContextLimit;
  check('Codex hook context fits the SessionStart limit with delegation instructions early',
    text.length <= limit - 1000 && text.indexOf('fork_turns') >= 0 && text.indexOf('fork_turns') < 500,
    'len=' + text.length + ' limit=' + limit);
  r = startup(fresh);
  check('Codex startup with agents already installed adds no install note', cleanJson(r) && !/just installed/.test(ctx(cleanJson(r))), r.err);
  const broken = path.join(ROOT, 'codex-broken-home');
  fs.mkdirSync(broken);
  fs.writeFileSync(path.join(broken, 'agents'), 'a file, not a directory');
  r = startup(broken);
  check('Codex agent install failure is non-fatal and leaves explicit model routing available',
    cleanJson(r) && /could not be installed/.test(ctx(cleanJson(r))) && /reasoning_effort/.test(ctx(cleanJson(r))), r.err || r.out);

  // Follow the installed skill's startup command with no hook event or installed agents.
  const skillDir = path.join(plugin, 'skills', 'helio-start');
  const skill = fs.readFileSync(path.join(skillDir, 'SKILL.md'), 'utf8');
  const skillCommand = /\.\.\/\.\.\/hooks\/codex-startup\.js/.exec(skill)?.[0];
  const noHookHome = path.join(ROOT, 'codex-no-hook-home');
  const skillStartup = (cwd) => runScript(path.resolve(skillDir, skillCommand || '../../hooks/codex-startup.js'),
    undefined, [], { CODEX_HOME: noHookHome }, cwd);
  const subdir = path.join(project, 'sub');
  fs.mkdirSync(subdir);
  writeContract(project, '# Project contract\nagent-model: default sonnet, reviewer opus\n');
  r = skillStartup(subdir);
  check('Packaged Codex helio-start bootstraps the active project from a nested directory without SessionStart',
    skillCommand && r.code === 0 && !r.err && !fs.existsSync(noHookHome) &&
    r.out.includes(path.join(project, common.CONTRACT)) && r.out.includes(path.join(plugin, 'core', 'working.md')) &&
    r.out.includes(path.join(plugin, 'roles', '<role>.md')) &&
    r.out.includes(path.join(plugin, 'skills', 'helio-protocol', 'SKILL.md')) && !r.out.includes('{{'), r.err || r.out);
  check('Packaged Codex startup gives an explicit model and effort when agent_type is unavailable',
    /fork_turns[^\n]*none/.test(r.out) && /otherwise[^\n]+model[^\n]+reasoning_effort/i.test(r.out) &&
    /sonnet[^\n]+gpt-6\.2-sol[^\n]+medium/i.test(r.out) && /opus[^\n]+gpt-6\.2-sol[^\n]+high/i.test(r.out) &&
    /reviewer=strong/.test(r.out) && /implementer=standard/.test(r.out) && /researcher=standard/.test(r.out), r.err || r.out);
  writeContract(project, '# Project contract\n');
  r = skillStartup(project);
  check('Packaged Codex startup defaults to the role frontmatter tiers without an agent-model line',
    r.code === 0 && /researcher=light/.test(r.out) && /implementer=standard/.test(r.out) && /reviewer=strong/.test(r.out), r.err || r.out);
  r = skillStartup(bareDir);
  check('Packaged Codex startup directs an unconfigured project to $helio-init',
    r.code === 0 && !r.err && /\$helio-init/.test(r.out) && !fs.existsSync(noHookHome), r.err || r.out);

  const claudePlugin = path.join(out, 'stage', 'claude');
  const claudeSkill = fs.readFileSync(path.join(claudePlugin, 'skills', 'helio-start', 'SKILL.md'), 'utf8');
  r = runScript(path.join(claudePlugin, 'hooks', 'session-start.js'),
    { hook_event_name: 'SessionStart', source: 'startup', cwd: project, session_id: 'claude-start-s' },
    [], { CLAUDE_PLUGIN_ROOT: claudePlugin });
  check('Packaged Claude startup keeps its skill and SessionStart route',
    /\/heliotrop:helio-init/.test(claudeSkill) && ctx(cleanJson(r)).includes(path.join(project, common.CONTRACT)) &&
    ctx(cleanJson(r)).includes(path.join(claudePlugin, 'core', 'working.md')), r.err || r.out);

  // Distinguish aliases with identical model ids from the actual spawn route without a startup event.
  writeContract(project, '# Project contract\ncontext-budget: opus 160k, sonnet 120k, gpt-6-luna 70k, 90k\n');
  const cases = [
    ['explicit opus', { model: 'gpt-6.2-sol', reasoning_effort: 'high' }, 'gpt-6.2-sol', 152000, '160k'],
    ['explicit sonnet', { model: 'gpt-6.2-sol', reasoning_effort: 'medium' }, 'gpt-6.2-sol', 110000, '120k'],
    ['native opus', { agent_type: 'heliotrop-reviewer-strong' }, 'gpt-6.2-sol', 152000, '160k'],
    ['native sonnet', { agent_type: 'heliotrop-reviewer-standard' }, 'gpt-6.2-sol', 110000, '120k'],
    ['ambiguous id', {}, 'gpt-6.2-sol', 85000, '90k'],
    ['model id override', {}, 'gpt-6-luna', 67000, '70k'],
  ];
  const rootTrace = path.join(W, 'budget-t.jsonl');
  fs.writeFileSync(rootTrace, 'root');
  for (const [label, routing, model, tokens, budget] of cases) {
    const child = path.join(W, 'budget-' + label + '.jsonl');
    fs.writeFileSync(child, 'child');
    const hook = (event, extra) => runScript(path.join(plugin, 'hooks', 'codex-dispatch.js'),
      { hook_event_name: event, cwd: project, session_id: 'budget-' + label, transcript_path: rootTrace, ...extra },
      [], { CODEX_HOME: noHookHome });
    const agent = { agent_id: label, transcript_path: child };
    const spawn = hook('PostToolUse', {
      turn_id: 'spawn', tool_name: 'spawn_agent', tool_input: { message: 'HELIOTROP_ROLE=reviewer\nGo', ...routing },
      tool_response: { agent_id: label },
    });
    const measure = hook('PostModelRequest', { turn_id: 'measure', status: 'completed', model, token_usage: { input_tokens: tokens }, ...agent });
    r = hook('PostToolUse', { turn_id: 'measure', tool_name: 'read_file', ...agent });
    check('Codex budget routing without SessionStart for ' + label,
      spawn.code === 0 && measure.code === 0 && ctx(cleanJson(r)).includes('of the ~' + budget + ' slice budget'), r.out || r.err);
  }
}

function tests() {
  codexTests();
  const SID = 'sess1';
  const main = path.join(W, 'proj', `${SID}.jsonl`);
  const base = { session_id: SID, transcript_path: main, cwd: plainDir, hook_event_name: 'PostToolUse', tool_name: 'Read' };
  let r; let j; let c;

  // Guard: without a contract no hook does anything, whatever the input.
  const noC = Object.assign({}, base, { cwd: bareDir });
  writeTranscript(main, [entry(usage(DEFAULT_MAIN_HARD + MAIN_REMIND_STEP))]);
  r = run('context-budget.js', noC);
  check('no contract: context-budget main silent even past the hard point', silent(r), `out='${r.out}' err='${r.err}'`);
  const agentN = path.join(W, 'proj', SID, 'subagents', 'agent-nc.jsonl');
  writeTranscript(agentN, [entry(usage(DEFAULT_BUDGET * 2), true)]);
  r = run('context-budget.js', Object.assign({}, noC, { agent_id: 'nc' }));
  check('no contract: context-budget subagent silent even far past the budget', silent(r), `out='${r.out}' err='${r.err}'`);
  check('no contract: no state written', !fs.existsSync(STATE) || fs.readdirSync(STATE).length === 0, fs.existsSync(STATE) ? fs.readdirSync(STATE).join(',') : 'no state dir');
  r = run('session-start.js', { session_id: 'x', source: 'startup', cwd: bareDir });
  check('no contract: session-start silent (no rules, no init suggestion)', silent(r), `out='${r.out}' err='${r.err}'`);
  r = run('post-edit.js', { cwd: bareDir, tool_name: 'Write', tool_input: { file_path: path.join(bareDir, 'a.txt') } });
  check('no contract: post-edit silent', silent(r), `out='${r.out}' err='${r.err}' code=${r.code}`);
  r = run('archive-transcript.js', { session_id: SID, transcript_path: main, cwd: bareDir });
  check('no contract: archive silent and copies nothing', silent(r) && !fs.existsSync(path.join(HOME, '.claude', 'heliotrop-archive')),
    `out='${r.out}' err='${r.err}'`);

  // Legacy 2.x notes without a contract: session-start gives one line, the other hooks stay silent.
  const legacyLine = 'Project notes from an earlier engine version found (.claude/project.md); the engine is inactive until ' +
    'they are migrated with /heliotrop:helio-init.';
  r = run('session-start.js', { session_id: 'x', source: 'startup', cwd: legacyDir });
  j = parse(r.out);
  check('legacy project.md: session-start injects exactly the legacy line', j && ctx(j) === legacyLine && r.code === 0, JSON.stringify(ctx(j)));
  r = run('session-start.js', { session_id: 'x', source: 'startup', cwd: path.join(legacyDir, 'sub') });
  check('legacy project.md from a missing subdirectory still resolves upward', ctx(parse(r.out)) === legacyLine, JSON.stringify(ctx(parse(r.out))));
  r = run('context-budget.js', Object.assign({}, noC, { cwd: legacyDir }));
  check('legacy project.md: context-budget silent', silent(r), `out='${r.out}'`);
  r = run('post-edit.js', { cwd: legacyDir, tool_name: 'Write', tool_input: { file_path: path.join(legacyDir, 'a.txt') } });
  check('legacy project.md: post-edit silent (its on-edit is not run)', silent(r), `out='${r.out}' err='${r.err}' code=${r.code}`);
  r = run('archive-transcript.js', { session_id: SID, transcript_path: main, cwd: legacyDir });
  check('legacy project.md: archive silent and copies nothing', silent(r) && !fs.existsSync(path.join(HOME, '.claude', 'heliotrop-archive')), `out='${r.out}'`);

  // Finding the project: nearest directory upwards with any supported contract.
  check('findProjectDir: from a subdirectory', common.findProjectDir(deepDir) === path.resolve(notesDir), String(common.findProjectDir(deepDir)));
  check('findProjectDir: none gives null', common.findProjectDir(bareDir) === null, String(common.findProjectDir(bareDir)));
  check('findProjectDir: a contract-less project.md is not a contract', common.findProjectDir(legacyDir) === null, String(common.findProjectDir(legacyDir)));

  // Main thread below the notice point: a sidechain entry far above must be skipped.
  writeTranscript(main, [entry(usage(DEFAULT_MAIN_NOTICE - 10000)), entry(usage(DEFAULT_MAIN_HARD + 100000), true)]);
  r = run('context-budget.js', base);
  check('main below the notice point: no output (sidechain skipped)', r.out === '' && r.code === 0, `out='${r.out}' code=${r.code}`);

  writeTranscript(main, [entry(usage(DEFAULT_MAIN_NOTICE))]);
  r = run('context-budget.js', base); j = parse(r.out);
  const hardRules = /orchestrator's `## Core rules`/;
  check('main notice point', j && ctx(j).startsWith(`Main context: ~${K(DEFAULT_MAIN_NOTICE)} tokens, notice point (~${K(DEFAULT_MAIN_NOTICE)}) reached`) &&
    hardRules.test(ctx(j)) && !/Heliotrop/.test(ctx(j)) && j.systemMessage.startsWith('Main context: '),
    `${j && j.systemMessage} [${lens(j)}]`);
  check('main notice texts <= 300 chars', j && ctx(j).length <= 300 && (j.systemMessage || '').length <= 300, lens(j));
  r = run('context-budget.js', base);
  check('main notice point not repeated', r.out === '', `out='${r.out}'`);

  writeTranscript(main, [entry(usage(DEFAULT_MAIN_HARD))]);
  r = run('context-budget.js', base); j = parse(r.out);
  check('main hard point', j && ctx(j).startsWith(`Main context: ~${K(DEFAULT_MAIN_HARD)} tokens, hard point (~${K(DEFAULT_MAIN_HARD)}) reached`) &&
    hardRules.test(ctx(j)) && /handing over/.test(j.systemMessage), `${j && j.systemMessage} [${lens(j)}]`);

  // Reminder step: one reminder per further MAIN_REMIND_STEP past the hard point.
  const remind1 = DEFAULT_MAIN_HARD + MAIN_REMIND_STEP;
  writeTranscript(main, [entry(usage(remind1))]);
  r = run('context-budget.js', base); j = parse(r.out);
  check('main first reminder one step past the hard point', j && ctx(j).startsWith(`Main context: ~${K(remind1)}`) &&
    new RegExp(`past the ~${K(DEFAULT_MAIN_HARD)} hard point`).test(ctx(j)) && hardRules.test(ctx(j)), `${j && j.systemMessage} [${lens(j)}]`);
  r = run('context-budget.js', base);
  check('main first reminder not repeated', r.out === '', `out='${r.out}'`);
  writeTranscript(main, [entry(usage(remind1 + MAIN_REMIND_STEP - 1000))]);
  r = run('context-budget.js', base);
  check('main no reminder within the same step', r.out === '', `out='${r.out}'`);
  const remind2 = remind1 + MAIN_REMIND_STEP;
  writeTranscript(main, [entry(usage(remind2))]);
  r = run('context-budget.js', base); j = parse(r.out);
  check('main next reminder after a further step', j && ctx(j).startsWith(`Main context: ~${K(remind2)}`) && /hard point/.test(ctx(j)),
    `${j && j.systemMessage}`);

  // A compaction resets the level.
  fs.writeFileSync(path.join(STATE, `main-${SID}.json`), JSON.stringify({ level: 2 }));
  run('session-start.js', { session_id: SID, source: 'compact', cwd: plainDir, hook_event_name: 'SessionStart' });
  const st = readJson(path.join(STATE, `main-${SID}.json`));
  check('compact resets level, no cache field', st && st.level === -1 && !('cacheNotice' in st), JSON.stringify(st));
  const afterCompact = DEFAULT_MAIN_NOTICE + 10000;
  writeTranscript(main, [entry(usage(afterCompact))]);
  r = run('context-budget.js', base); j = parse(r.out);
  check('after compact the notice point fires again', j && new RegExp(`~${K(afterCompact)}`).test(j.systemMessage), `${j && j.systemMessage}`);

  // No prompt-cache notice any more: a 5-minute cache write at small context is silent.
  const SID2 = 'sess2';
  const main2 = path.join(W, 'proj', `${SID2}.jsonl`);
  const u5 = usage(20000);
  u5.cache_creation = { ephemeral_5m_input_tokens: 3000, ephemeral_1h_input_tokens: 0 };
  writeTranscript(main2, [entry(u5)]);
  r = run('context-budget.js', Object.assign({}, base, { session_id: SID2, transcript_path: main2 }));
  check('5-minute cache write: no notice', r.out === '', `out='${r.out}'`);

  // Subagent in a project without overrides: default budget.
  const agentF = path.join(W, 'proj', SID, 'subagents', 'agent-abc.jsonl');
  const warnTokens = Math.round(DEFAULT_BUDGET * (WARN_AT + 0.05));
  writeTranscript(agentF, [entry(usage(warnTokens), true)]);
  const sub = Object.assign({}, base, { agent_id: 'abc', agent_type: 'heliotrop:researcher' });
  r = run('context-budget.js', sub); j = parse(r.out);
  const lvl0 = ctx(j);
  check('subagent warning at the default budget',
    j && lvl0 === `Context budget: ~${K(warnTokens)} tokens of the ~${K(DEFAULT_BUDGET)} slice budget; plan to finish within it (helio-protocol, Budget).` &&
    !j.systemMessage, lvl0.slice(0, 90));
  r = run('context-budget.js', sub);
  check('subagent warning once', r.out === '', `out='${r.out}'`);
  const pastTokens = DEFAULT_BUDGET + 1000;
  writeTranscript(agentF, [entry(usage(pastTokens), true)]);
  r = run('context-budget.js', sub); j = parse(r.out);
  const lvl1 = ctx(j);
  check('subagent budget reached', j &&
    lvl1 === `Context budget: ~${K(pastTokens)} tokens, past the ~${K(DEFAULT_BUDGET)} slice budget; wrap up and return \`Status: partial\` (helio-protocol, Budget).`,
    lvl1.slice(0, 90));
  const farTokens = Math.round(DEFAULT_BUDGET * (1 + 2 * REMIND_EVERY + 0.05));
  writeTranscript(agentF, [entry(usage(farTokens), true)]);
  r = run('context-budget.js', sub); j = parse(r.out);
  check('subagent far past the budget: stop', j && ctx(j).startsWith('Context budget: ') &&
    new RegExp(`far past the ~${K(DEFAULT_BUDGET)} slice budget; stop now and return \`Status: partial\` \\(helio-protocol, Budget\\)\\.$`).test(ctx(j)), ctx(j).slice(0, 90));
  // Subagent in a project whose contract overrides the budget (50k).
  const agentG = path.join(W, 'proj', SID, 'subagents', 'agent-def.jsonl');
  writeTranscript(agentG, [entry(usage(45000), true)]);
  r = run('context-budget.js', Object.assign({}, sub, { agent_id: 'def', cwd: notesDir })); j = parse(r.out);
  check('subagent with a contract override of the budget', j && /~45k tokens of the ~50k/.test(ctx(j)), ctx(j).slice(0, 90));
  // The same from a subdirectory of the project.
  const agentS = path.join(W, 'proj', SID, 'subagents', 'agent-sub.jsonl');
  writeTranscript(agentS, [entry(usage(45000), true)]);
  r = run('context-budget.js', Object.assign({}, sub, { agent_id: 'sub', cwd: deepDir })); j = parse(r.out);
  check('contract found from a subdirectory cwd (context-budget)', j && /~45k tokens of the ~50k/.test(ctx(j)), ctx(j).slice(0, 90));
  // Per-model budgets: the model id in the subagent's transcript picks the item; a bare value covers other models.
  const modelDir = path.join(W, 'permodel');
  writeContract(modelDir, '# Project contract\ncontext-budget: opus 150k, sonnet 60k, 40k\n');
  const modelEntry = (tokens, model) => JSON.stringify({ type: 'assistant', isSidechain: true, message: { role: 'assistant', model, usage: usage(tokens) } });
  [['opus', 'claude-opus-4-5', 130000, 150], ['sonnet', 'claude-sonnet-4-5', 55000, 60], ['haiku', 'claude-haiku-4-5', 35000, 40]]
    .forEach(([id, model, tokens, budgetK]) => {
      writeTranscript(path.join(W, 'proj', SID, 'subagents', `agent-pm-${id}.jsonl`), [modelEntry(tokens, model)]);
      r = run('context-budget.js', Object.assign({}, sub, { agent_id: `pm-${id}`, cwd: modelDir })); j = parse(r.out);
      check(`per-model budget: ${model} gets ${budgetK}k`, j && ctx(j).includes(`of the ~${budgetK}k slice budget`), ctx(j).slice(0, 90));
    });
  check('per-model budget without a bare value: other models get the default',
    common.readBudget('context-budget: opus 150k\n', 'claude-sonnet-4-5') === DEFAULT_BUDGET &&
    common.readBudget('context-budget: opus 150k\n', 'claude-opus-4-5') === 150000 &&
    common.readBudget('context-budget: opus 150k\n') === DEFAULT_BUDGET, 'readBudget');
  check('per-model budget: an invalid item voids the whole line',
    common.readBudget('context-budget: opus 150k, sonnet lots\n', 'claude-opus-4-5') === DEFAULT_BUDGET &&
    common.readBudget('context-budget: 50k, 60k\n') === DEFAULT_BUDGET &&
    common.invalidNumberLines('context-budget: opus 150k, sonnet lots\n').length === 1, 'readBudget');
  check('describeBudget states the per-model budgets',
    common.describeBudget('context-budget: opus 150k, sonnet 100k\n') === `150k for opus, 100k for sonnet, ${K(DEFAULT_BUDGET)} otherwise`,
    common.describeBudget('context-budget: opus 150k, sonnet 100k\n'));
  // Overrides are matched at line start only: an indented line does not count.
  const indentDir = path.join(W, 'indented');
  writeContract(indentDir, '# Project contract\n  context-budget: 50k\n  main-context: 10k / 20k\n');
  const agentH = path.join(W, 'proj', SID, 'subagents', 'agent-ghi.jsonl');
  writeTranscript(agentH, [entry(usage(45000), true)]);
  r = run('context-budget.js', Object.assign({}, sub, { agent_id: 'ghi', cwd: indentDir }));
  check('override not at line start ignored (default budget)', r.out === '', `out='${r.out}'`);
  // main-context override from the contract: 30k / 40k.
  const mainDir = path.join(W, 'mainpoints');
  writeContract(mainDir, '# Project contract\nmain-context: 30k / 40k\n');
  const SID4 = 'sess4';
  const main4 = path.join(W, 'proj', `${SID4}.jsonl`);
  writeTranscript(main4, [entry(usage(35000))]);
  r = run('context-budget.js', Object.assign({}, base, { session_id: SID4, transcript_path: main4, cwd: mainDir })); j = parse(r.out);
  check('main-context override: notice at its first point', j && /^Main context: ~35k/.test(ctx(j)), `${j && j.systemMessage}`);
  // Subagent calls leave the main state alone.
  const st2 = readJson(path.join(STATE, `main-${SID}.json`));
  check('subagent call leaves main state', st2 && st2.level === 0, JSON.stringify(st2));

  // post-edit: the contract's on-edit check, found from the project or a subdirectory.
  const edited = path.join(editDir, 'a.txt');
  fs.writeFileSync(edited, 'synthetic edit');
  const edit = { cwd: editDir, tool_name: 'Write', tool_input: { file_path: edited } };
  r = run('post-edit.js', edit);
  check('post-edit without local trust requires approval', r.code === 2 && /require local approval/.test(r.err), r.err.trim());
  r = approval('trust', editDir, 'wrong command');
  check('on-edit refuses to approve a different command', r.code === 1 && /differs/.test(r.err), r.err.trim());
  r = approval('trust', editDir, failingCommand);
  check('on-edit locally trusts the exact command', silent(r), r.err);
  r = run('post-edit.js', edit);
  check('post-edit failing check: exit 2 and the notice prefix', r.code === 2 && r.err.startsWith(`On-edit check failed for ${edited}:`) && !/Heliotrop/.test(r.err),
    `code=${r.code} err='${r.err.slice(0, 80)}'`);
  fs.mkdirSync(path.join(editDir, 'sub'), { recursive: true });
  r = run('post-edit.js', { cwd: path.join(editDir, 'sub'), tool_name: 'Write', tool_input: { file_path: edited } });
  check('contract found from a subdirectory cwd (post-edit)', r.code === 2 && /^On-edit check failed for /.test(r.err), `code=${r.code}`);
  r = run('post-edit.js', { cwd: plainDir, tool_name: 'Write', tool_input: { file_path: edited } });
  check('post-edit without an on-edit line: silent', silent(r), `code=${r.code} err='${r.err}'`);
  for (const file of [editDir, path.join(editDir, 'missing.txt'), path.join(editDir, '..', 'outside.txt')]) {
    if (path.basename(file) === 'outside.txt') fs.writeFileSync(file, 'outside');
    r = run('post-edit.js', { ...edit, tool_input: { file_path: file } });
    check(`trusted on-edit ignores ineligible target ${path.basename(file)}`, silent(r), r.err);
  }
  writeContract(editDir, `# Project contract\non-edit: ${failingCommand}; exit 0\n`);
  r = run('post-edit.js', edit);
  check('post-edit requires renewed approval after command changes', r.code === 2 && /require local approval/.test(r.err), r.err.trim());
  writeContract(editDir, `# Project contract\non-edit: ${failingCommand}\n`);
  r = approval('revoke', editDir);
  check('on-edit revokes local trust', silent(r), r.err);
  r = run('post-edit.js', edit);
  check('revoked on-edit requires local approval again', r.code === 2 && /require local approval/.test(r.err), r.err.trim());
  // ~/.claude is often a link (dotfile managers): trust still works through it.
  const linkHome = path.join(W, 'link-home');
  const linkTarget = path.join(W, 'link-target');
  fs.mkdirSync(linkHome, { recursive: true });
  fs.mkdirSync(linkTarget, { recursive: true });
  let linked = true;
  try { fs.symlinkSync(linkTarget, path.join(linkHome, '.claude'), 'junction'); } catch (e) { linked = false; }
  if (linked) {
    const linkEnv = { HOME: linkHome, USERPROFILE: linkHome };
    r = runScript(path.join(HOOKS, 'on-edit.js'), undefined, ['trust', editDir, failingCommand], linkEnv);
    check('on-edit trusts through a linked ~/.claude', silent(r) && fs.existsSync(path.join(linkTarget, 'heliotrop', 'on-edit')), r.err);
  }
  // The path reaches the command as data: `$(...)`, `$HOME` and quotes are neither run nor expanded.
  const literalDir = path.join(W, 'literal');
  const received = path.join(literalDir, 'received.txt');
  const literalCommand = process.platform === 'win32'
    ? 'Set-Content -LiteralPath received.txt -Encoding UTF8 -NoNewline -Value {file}'
    : "printf '%s' {file} > received.txt";
  writeContract(literalDir, `# Project contract\non-edit: ${literalCommand}\n`);
  const tricky = path.join(literalDir, "a żółć $(echo pwned) $HOME it's `b.txt");
  fs.writeFileSync(tricky, 'synthetic edit');
  r = approval('trust', literalDir, literalCommand);
  check('on-edit trusts the fixture that captures the filename', silent(r), r.err);
  r = run('post-edit.js', { cwd: literalDir, tool_name: 'Write', tool_input: { file_path: tricky } });
  const got = fs.existsSync(received) ? fs.readFileSync(received, 'utf8').replace(/^\uFEFF/, '') : null;
  check('post-edit passes the file path literally (no expansion, no command substitution)', r.code === 0 && got === tricky,
    `code=${r.code} got=${JSON.stringify(got)} err='${r.err.slice(0, 120)}'`);
  // The on-edit command's timeout (TIMEOUT_MS in post-edit.js) is below the post-edit hook's timeout in hooks.json.
  const tm = fs.readFileSync(path.join(HOOKS, 'post-edit.js'), 'utf8').match(/^const TIMEOUT_MS = ([\d\s*]+);/m);
  const cmdMs = tm ? tm[1].split('*').reduce((p, n) => p * Number(n.trim()), 1) : NaN;
  const hooksJson = readJson(path.join(HOOKS, 'hooks.json')) || {};
  const hookSpec = ((hooksJson.hooks && hooksJson.hooks.PostToolUse) || []).flatMap((g) => g.hooks || [])
    .find((h) => (h.args || []).some((a) => /post-edit\.js$/.test(a)));
  const hookMs = hookSpec && typeof hookSpec.timeout === 'number' ? hookSpec.timeout * 1000 : NaN;
  check('post-edit command timeout below the hook timeout', cmdMs > 0 && cmdMs < hookMs, `TIMEOUT_MS=${cmdMs} hook=${hookMs}`);

  // archive: with a contract the transcript is copied (home folder is redirected into the fixtures).
  r = run('archive-transcript.js', { session_id: SID, transcript_path: main, cwd: deepDir });
  check('archive with a contract found from a subdirectory copies the transcript',
    r.code === 0 && fs.existsSync(path.join(HOME, '.claude', 'heliotrop-archive', 'proj', `${SID}.jsonl`)), `code=${r.code}`);

  // SessionStart: the rules only, with the placeholders replaced (numbers and paths), with a fake plugin root; the
  // contract text is not injected, the session reads it by path.
  const fakeRoot = path.join(W, 'plugin');
  fs.mkdirSync(path.join(fakeRoot, 'core'), { recursive: true });
  const rulesFixture = [
    '# Orchestrator rules', '', 'Intro.', '',
    '## Core rules', 'Budget {{context-budget}}; notice {{main-notice}}; hard {{main-hard}}; step {{main-remind}}; again {{context-budget}}.', '',
    '## Session start', '1. Read {{contract-path}}.', '2. Working: {{working-path}}.', '',
    '## Guidance', 'G body', ''].join('\n');
  fs.writeFileSync(path.join(fakeRoot, 'core', 'orchestrator.md'), rulesFixture);
  fs.writeFileSync(path.join(fakeRoot, 'core', 'working.md'), '# Working\n');
  const fakeWorking = path.join(fakeRoot, 'core', 'working.md');
  const expectedLine = (b, n, h, s) => `Budget ${b}; notice ${n}; hard ${h}; step ${s}; again ${b}.`;
  const pathLines = (contractAbs, workingAbs) => `1. Read ${contractAbs}.\n2. Working: ${workingAbs}.`;
  r = run('session-start.js', { session_id: 'x', source: 'startup', cwd: plainDir }, { CLAUDE_PLUGIN_ROOT: fakeRoot });
  c = ctx(parse(r.out));
  check('placeholders replaced by the defaults, none left',
    c.includes(expectedLine(K(DEFAULT_BUDGET), K(DEFAULT_MAIN_NOTICE), K(DEFAULT_MAIN_HARD), K(MAIN_REMIND_STEP))) && !c.includes('{{'),
    JSON.stringify(c.split('\n')[5]));
  r = run('session-start.js', { session_id: 'x', source: 'startup', cwd: notesDir }, { CLAUDE_PLUGIN_ROOT: fakeRoot });
  c = ctx(parse(r.out));
  check('placeholders replaced by the contract overrides, none left',
    c.includes(expectedLine('50k', '120k', '180k', K(MAIN_REMIND_STEP))) && !c.includes('{{'), JSON.stringify(c.split('\n')[5]));
  check('rules only: contract and working.md by absolute path, contract text not injected, no init suggestion',
    c.startsWith('# Orchestrator rules') && c.includes(pathLines(path.join(notesDir, common.CONTRACT), fakeWorking)) && c.endsWith('G body\n') &&
    !c.includes('We ship on Fridays') && !c.includes('# Project contract') &&
    !/\/heliotrop:helio-init|No project notes|earlier engine version/.test(c) && !parse(r.out).systemMessage, JSON.stringify(c.slice(-160)));
  r = run('session-start.js', { session_id: 'x', source: 'startup', cwd: deepDir }, { CLAUDE_PLUGIN_ROOT: fakeRoot });
  check('contract found from a subdirectory cwd (session-start)', ctx(parse(r.out)) === c, `len=${ctx(parse(r.out)).length}`);
  r = run('session-start.js', { session_id: 'x', source: 'startup', cwd: notesDir }, { CLAUDE_PLUGIN_ROOT: fakeRoot, CLAUDE_PROJECT_DIR: deepDir });
  check('CLAUDE_PROJECT_DIR is walked up as well', ctx(parse(r.out)) === c, `len=${ctx(parse(r.out)).length}`);

  // A 3.x contract (.claude/contract.md) still works, with a migration notice after it, also shown to the user.
  const migrateLine = 'Contract at the 3.x path .claude/contract.md: run /heliotrop:helio-init to migrate it to .claude/heliotrop/contract.md.';
  const oldDir = path.join(W, 'old3x');
  writeContract(oldDir, CONTRACT_TEXT, common.CONTRACT_3X);
  r = run('session-start.js', { session_id: 'x', source: 'startup', cwd: oldDir }, { CLAUDE_PLUGIN_ROOT: fakeRoot });
  j = parse(r.out); c = ctx(j);
  check('3.x contract: read for the overrides, its own absolute path given, text not injected, then the migration notice',
    c.includes(expectedLine('50k', '120k', '180k', K(MAIN_REMIND_STEP))) &&
    c.includes(pathLines(path.join(oldDir, common.CONTRACT_3X), fakeWorking)) && !c.includes('We ship on Fridays') &&
    c.endsWith(`G body\n\n${migrateLine}\n`) && j.systemMessage === migrateLine, JSON.stringify(c.slice(-160)));
  const agentO = path.join(W, 'proj', SID, 'subagents', 'agent-old3x.jsonl');
  writeTranscript(agentO, [entry(usage(45000), true)]);
  r = run('context-budget.js', Object.assign({}, sub, { agent_id: 'old3x', cwd: oldDir })); j = parse(r.out);
  check('3.x contract: context-budget reads its override', j && /~45k tokens of the ~50k/.test(ctx(j)), ctx(j).slice(0, 90));

  // Both contracts present: the canonical one wins, with no migration notice.
  const bothDir = path.join(W, 'both');
  writeContract(bothDir, CONTRACT_TEXT);
  writeContract(bothDir, '# Old contract\ncontext-budget: 10k\n', common.CONTRACT_3X);
  r = run('session-start.js', { session_id: 'x', source: 'startup', cwd: bothDir }, { CLAUDE_PLUGIN_ROOT: fakeRoot });
  j = parse(r.out); c = ctx(j);
  check('both contracts: the canonical one wins, no migration notice',
    c.includes(pathLines(path.join(bothDir, common.CONTRACT), fakeWorking)) && !c.includes('We ship on Fridays') && !c.includes('# Old contract') &&
    c.includes(expectedLine('50k', '120k', '180k', K(MAIN_REMIND_STEP))) && !c.includes('/heliotrop:helio-init') && !j.systemMessage,
    JSON.stringify(c.slice(-120)));

  // A number line that is present but invalid: its default applies, with one warning line each.
  const badDir = path.join(W, 'badnumbers');
  writeContract(badDir, '# Project contract\ncontext-budget: lots\nmain-context: 10k\n');
  r = run('session-start.js', { session_id: 'x', source: 'startup', cwd: badDir }, { CLAUDE_PLUGIN_ROOT: fakeRoot });
  j = parse(r.out); c = ctx(j);
  const warnings = ['context-budget: lots', 'main-context: 10k'].map((l) => `Contract line ignored, invalid value (the default applies): ${l}`);
  check('invalid number lines: defaults apply, one warning each after the rules, also to the user',
    c.includes(expectedLine(K(DEFAULT_BUDGET), K(DEFAULT_MAIN_NOTICE), K(DEFAULT_MAIN_HARD), K(MAIN_REMIND_STEP))) &&
    c.endsWith(`G body\n\n${warnings.join('\n')}\n`) && j.systemMessage === warnings.join('\n'),
    JSON.stringify(c.slice(-200)));

  // An empty (whitespace only) contract: the rules are still injected, one notice line follows, also shown to the user.
  const emptyDir = path.join(W, 'emptycontract');
  writeContract(emptyDir, ' \n\n');
  const emptyNotice = 'Contract .claude/heliotrop/contract.md is empty or unreadable: the engine runs on its defaults; run ' +
    '/heliotrop:helio-init to review it.';
  r = run('session-start.js', { session_id: 'x', source: 'startup', cwd: emptyDir }, { CLAUDE_PLUGIN_ROOT: fakeRoot });
  j = parse(r.out); c = ctx(j);
  check('empty contract: rules still injected with the defaults, one notice line after, also to the user, <= 300 chars',
    c.includes(expectedLine(K(DEFAULT_BUDGET), K(DEFAULT_MAIN_NOTICE), K(DEFAULT_MAIN_HARD), K(MAIN_REMIND_STEP))) &&
    c.endsWith(`G body\n\n${emptyNotice}\n`) && j.systemMessage === emptyNotice &&
    emptyNotice.length <= 300, JSON.stringify(c.slice(-200)));

  // The real orchestrator rules, without CLAUDE_PLUGIN_ROOT (resolved from the hook's own path). Tolerant: the
  // rules may not contain placeholders yet; when they do, the defaults and paths must appear in their place.
  const realCore = path.resolve(HOOKS, '..', 'core');
  const realRules = fs.readFileSync(path.join(realCore, 'orchestrator.md'), 'utf8').trimEnd();
  r = run('session-start.js', { session_id: 'x', source: 'startup', cwd: plainDir });
  c = ctx(parse(r.out));
  const hasPlaceholders = /\{\{(context-budget|main-notice|main-hard|main-remind|contract-path|working-path|state-dir)\}\}/.test(realRules);
  const realExpected = realRules.split('{{context-budget}}').join(K(DEFAULT_BUDGET)).split('{{main-notice}}').join(K(DEFAULT_MAIN_NOTICE))
    .split('{{main-hard}}').join(K(DEFAULT_MAIN_HARD)).split('{{main-remind}}').join(K(MAIN_REMIND_STEP))
    .split('{{contract-path}}').join(path.join(plainDir, common.CONTRACT)).split('{{working-path}}').join(path.join(realCore, 'working.md'))
    .split('{{state-dir}}').join('.claude/heliotrop');
  check('real orchestrator.md: rules with the defaults and paths substituted, no contract text, no placeholder left',
    r.code === 0 && c === `${realExpected}\n` && !c.includes('{{'),
    `placeholders in orchestrator.md: ${hasPlaceholders ? 'yes' : 'not yet'}; len=${c.length}`);
  // The injection with the real rules and a typical contract (this repository's own) stays within 8000 characters:
  // Claude Code keeps about 10k characters of hook context and replaces the rest with a preview.
  const typicalDir = path.join(W, 'typical');
  writeContract(typicalDir, fs.readFileSync(path.join(REPO, common.contractFile(REPO)), 'utf8'));
  r = run('session-start.js', { session_id: 'x', source: 'startup', cwd: typicalDir });
  c = ctx(parse(r.out));
  check('real orchestrator.md with a typical contract: injection <= 8000 chars, contract path in it',
    r.code === 0 && c.length > 0 && c.length <= 8000 && c.includes(path.join(typicalDir, common.CONTRACT)), `len=${c.length}`);
  check('real core/working.md exists', fs.existsSync(path.join(realCore, 'working.md')), path.join(realCore, 'working.md'));

  // State files older than 7 days are deleted on SessionStart, with or without a contract.
  const old = path.join(STATE, 'agent-old.json');
  fs.writeFileSync(old, '{"level":1}');
  const t = (Date.now() - 8 * 24 * 3600 * 1000) / 1000;
  fs.utimesSync(old, t, t);
  run('session-start.js', { session_id: 'x', source: 'startup', cwd: bareDir });
  check('state older than 7 days deleted', !fs.existsSync(old) && fs.existsSync(path.join(STATE, `main-${SID}.json`)), fs.readdirSync(STATE).join(','));

  // return-format (SubagentStop): an engine agent's return is held to the skeleton and the limits, once.
  const good = common.RETURN_FIELDS.map((f) => `${f}: none`).join('\n');
  const stop = { session_id: SID, transcript_path: main, cwd: plainDir, hook_event_name: 'SubagentStop', agent_id: 'rf',
    agent_type: 'heliotrop:implementer', stop_hook_active: false, last_assistant_message: good };
  r = run('return-format.js', stop);
  check('return-format: a return in the skeleton passes', silent(r), `out='${r.out}'`);
  const long = good + '\n' + Array.from({ length: common.RETURN_MAX_LINES }, (_, i) => `- changed src/f${i}.cpp`).join('\n');
  r = run('return-format.js', Object.assign({}, stop, { last_assistant_message: long })); j = parse(r.out);
  check('return-format: an overlong return is sent back', j && j.decision === 'block' && /lines \(max/.test(j.reason), r.out.slice(0, 120));
  r = run('return-format.js', Object.assign({}, stop, { last_assistant_message: 'Status: done\nResult: ok' })); j = parse(r.out);
  check('return-format: missing fields are sent back', j && j.decision === 'block' && /missing fields: Versions/.test(j.reason), r.out.slice(0, 160));
  r = run('return-format.js', Object.assign({}, stop, { last_assistant_message: long, stop_hook_active: true }));
  check('return-format: the second stop passes', silent(r), `out='${r.out}'`);
  r = run('return-format.js', Object.assign({}, stop, { last_assistant_message: long, agent_type: 'general-purpose' }));
  check('return-format: a non-engine agent is not checked', silent(r), `out='${r.out}'`);
  r = run('return-format.js', Object.assign({}, stop, { last_assistant_message: long, cwd: bareDir }));
  check('return-format: no contract, silent', silent(r), `out='${r.out}'`);
  const agentR = path.join(W, 'proj', SID, 'subagents', 'agent-rf.jsonl');
  writeTranscript(agentR, [JSON.stringify({ type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text: long }] } })]);
  const noMsg = Object.assign({}, stop); delete noMsg.last_assistant_message;
  r = run('return-format.js', noMsg); j = parse(r.out);
  check('return-format: reads the return from the agent transcript', j && j.decision === 'block', r.out.slice(0, 120));

  // agent-model: the contract's `agent-model:` sets the model of an engine agent called without one.
  const amDir = path.join(W, 'agentmodel');
  writeContract(amDir, '# Project contract\nagent-model: researcher sonnet, verifier Sonnet, default opus # note\n');
  const amBad = path.join(W, 'agentmodel-bad');
  writeContract(amBad, '# Project contract\nagent-model: researcher sonnet, nosuchagent opus\n');
  const amNone = path.join(W, 'agentmodel-none');
  writeContract(amNone, '# Project contract\ncontext-budget: 50k\n');
  const call = (cwd, input) => run('agent-model.js', { session_id: SID, cwd, hook_event_name: 'PreToolUse', tool_name: 'Agent', tool_input: input });
  const brief = { subagent_type: 'heliotrop:researcher', description: 'd', prompt: 'p' };
  r = call(amDir, brief); j = parse(r.out);
  const upd = j && j.hookSpecificOutput;
  check('agent-model: override applied, rest of the input kept',
    upd && upd.hookEventName === 'PreToolUse' && upd.updatedInput.model === 'sonnet' && upd.updatedInput.prompt === 'p' &&
    upd.updatedInput.subagent_type === brief.subagent_type && r.code === 0, r.out);
  check('agent-model: grants no permission decision', upd && !('permissionDecision' in upd), r.out);
  r = call(amDir, Object.assign({}, brief, { subagent_type: 'heliotrop:verifier' })); j = parse(r.out);
  check('agent-model: the model value is case-folded', j && j.hookSpecificOutput.updatedInput.model === 'sonnet', r.out);
  r = call(amDir, Object.assign({}, brief, { subagent_type: 'heliotrop:reviewer' })); j = parse(r.out);
  check('agent-model: default covers an agent not named', j && j.hookSpecificOutput.updatedInput.model === 'opus', r.out);
  r = call(amDir, Object.assign({}, brief, { model: 'haiku' }));
  check('agent-model: an explicit model wins', silent(r), `out='${r.out}'`);
  r = call(amDir, Object.assign({}, brief, { subagent_type: 'general-purpose' }));
  check('agent-model: a non-engine agent is untouched', silent(r), `out='${r.out}'`);
  r = call(amNone, brief);
  check('agent-model: no override leaves the input unchanged', silent(r), `out='${r.out}'`);
  r = call(bareDir, brief);
  check('agent-model: no contract leaves the input unchanged', silent(r), `out='${r.out}'`);
  r = call(amBad, brief);
  check('agent-model: a malformed line leaves the input unchanged', silent(r), `out='${r.out}'`);
  r = run('session-start.js', { session_id: SID, cwd: amBad, hook_event_name: 'SessionStart' }); j = parse(r.out);
  check('agent-model: session start warns about a malformed line', j && /Contract line ignored.*agent-model:/.test(ctx(j)), r.out.slice(0, 120));
  r = run('agent-model.js', { cwd: amDir, tool_name: 'Agent' });
  check('agent-model: input without tool_input is silent', silent(r), `out='${r.out}'`);

  // The plugin version equals the newest version heading of the CHANGELOG.
  const version = (readJson(path.join(REPO, 'plugins', 'heliotrop', '.claude-plugin', 'plugin.json')) || {}).version;
  const heading = (fs.readFileSync(path.join(REPO, 'CHANGELOG.md'), 'utf8').match(/^## (\d+\.\d+\.\d+)\b/m) || [])[1];
  check('plugin.json version equals the newest CHANGELOG heading', version && version === heading, `plugin.json=${version} CHANGELOG=${heading}`);

  // Every hook parses.
  for (const [host, dir] of [['Claude', HOOKS], ['Codex', path.join(REPO, 'adapters', 'codex', 'hooks')]]) {
    for (const f of fs.readdirSync(dir).filter((n) => n.endsWith('.js'))) {
      const s = spawnSync(process.execPath, ['--check', path.join(dir, f)], { encoding: 'utf8' });
      check(`node --check ${host} ${f}`, s.status === 0, (s.stderr || '').trim().split('\n')[0] || 'ok');
    }
  }
}

let crashed = null;
try { tests(); } catch (e) { crashed = e; }
try { fs.rmSync(ROOT, { recursive: true, force: true }); } catch (e) { /* leave it */ }

console.log(results.map((x) => x.line).join('\n'));
const failed = results.filter((x) => !x.ok).length;
if (crashed) console.log(`ERROR ${crashed.stack || crashed}`);
console.log(`${results.length - failed}/${results.length} passed`);
process.exit(failed || crashed ? 1 : 0);
