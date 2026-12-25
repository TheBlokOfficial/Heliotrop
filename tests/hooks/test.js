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
  DEFAULT_BUDGET, DEFAULT_MAIN, BUDGET_REPEAT_STEP, USER_SILENT_MS, RETURN_MAX_LINES, RETURN_MAX_CHARS,
  RETURN_REJECT_CHARS, formatK: K,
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

// A second or later subagent notice: close and return partial, without the first one's "finish it" choice.
const isClosingNotice = (text, tokens, budget) => text.startsWith(`Context budget: ~${K(tokens)} tokens, past the ~${K(budget)}`) &&
  /\bclose\b/i.test(text) && text.includes('`Status: partial`') && text.includes('helio-protocol, Budget') &&
  !/about 15 turns, finish it/.test(text);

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
  check('Codex legacy project notes use the Codex init name', /until \$helio-init creates a contract/.test(ctx(cleanJson(r))), r.out);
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
  // Notices start at the main point (the pair's second value, 40k) and the backstop (50k). The main one is said once
  // per context; the child one repeats every further step.
  r = post('early');
  check('Codex tool without a model measurement is silent', silent(r), r.out || r.err);
  r = model('main', 35000);
  check('Codex model measurement is diagnostic only', silent(r), r.out || r.err);
  r = post('different-turn');
  check('Codex ignores a measurement from a different turn', silent(r), r.out || r.err);
  r = post('main');
  check('Codex is silent below the main point (the second value of a pair)', silent(r), r.out || r.err);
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
  model('main', 45000);
  r = post('main');
  const mainText = ctx(cleanJson(r));
  check('Codex main notice has the time-unknown text, from input tokens alone',
    mainText.startsWith('Main context: ~45k tokens, past the ~40k point. If the user wrote within the last 30 minutes'),
    r.out || r.err);
  model('main', 45000);
  r = post('main');
  check('Codex repeated request and tool do not replay a notice', silent(r), r.out || r.err);
  model('later', 500000);
  r = post('later');
  check('Codex says the main point once per context, however far it grows', silent(r), r.out || r.err);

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
  event('PostCompact');
  model('parallel', 55000, a);
  model('parallel', 61000, b);
  model('parallel', 45000);
  r = post('parallel', { transcript_path: childA });
  check('Codex attributes agent A by its distinct measured transcript',
    /~55k tokens, past the ~50k backstop/.test(ctx(cleanJson(r))), r.out || r.err);
  r = post('parallel', b);
  check('Codex independently attributes agent B by id in the same session and turn',
    /~61k tokens, past the ~50k backstop/.test(ctx(cleanJson(r))), r.out || r.err);
  r = post('parallel');
  check('Codex independently attributes the parent in the same session and turn', /Main context: ~45k/.test(ctx(cleanJson(r))), r.out || r.err);
  r = post('parallel', a);
  check('Codex agent A notice does not repeat after explicit id attribution', silent(r), r.out || r.err);
  model('further', 101000, a);
  r = post('further', a);
  check('Codex child notice repeats one step past the backstop', isClosingNotice(ctx(cleanJson(r)), 101000, 50000), r.out || r.err);
  model('further', 140000, a);
  r = post('further', a);
  check('Codex child notice does not repeat within a step', silent(r), r.out || r.err);

  event('PostCompact');
  model('child-compact', 155000, a);
  model('child-compact', 101000, b);
  model('child-compact', 100000);
  r = event('PostCompact', a);
  check('Codex child PostCompact is silent', silent(r), r.out || r.err);
  r = post('child-compact', a);
  check('Codex child PostCompact discards that child measurement', silent(r), r.out || r.err);
  r = post('child-compact', b);
  check('Codex child PostCompact preserves the other child measurement', /~101k tokens/.test(ctx(cleanJson(r))), r.out || r.err);
  r = post('child-compact');
  check('Codex child PostCompact preserves the parent measurement', /Main context: ~100k/.test(ctx(cleanJson(r))), r.out || r.err);
  model('child-compact', 55000, a);
  r = post('child-compact', a);
  check('Codex child PostCompact resets that child notice level and retains its role', /~55k tokens/.test(ctx(cleanJson(r))) && /about 15 turns, finish it/.test(ctx(cleanJson(r))),
    r.out || r.err);

  const unrelated = { agent_id: 'unrelated', transcript_path: trace };
  event('PostCompact');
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
  model('compacted', 45000);
  r = post('compacted');
  check('Codex says the main point after a compaction', /Main context: ~45k/.test(ctx(cleanJson(r))), r.out || r.err);
  event('PostCompact');
  model('compacted-again', 45000);
  r = post('compacted-again');
  check('Codex PostCompact resets main notice levels', /Main context: ~45k/.test(ctx(cleanJson(r))), r.out || r.err);
  model('compacted', 55000, a);
  r = post('compacted', a);
  check('Codex parent PostCompact preserves the child notice level', silent(r), r.out || r.err);
  model('compacted', 101000, a);
  r = post('compacted', a);
  check('Codex parent PostCompact retains child role attribution',
    /~101k tokens, past the ~50k backstop/.test(ctx(cleanJson(r))), r.out || r.err);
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
  const long = good.replace('Status: none', 'Status: ' + 'x'.repeat(RETURN_REJECT_CHARS));
  r = substop({ last_assistant_message: long });
  check('Codex corrects a grossly long report', cleanJson(r)?.decision === 'block' &&
    /characters \(target/.test(cleanJson(r)?.reason), r.out || r.err);
  r = substop({ last_assistant_message: long });
  check('Codex refuses the same agent for length only once', silent(r), r.out || r.err);
  r = substop({ last_assistant_message: 'Status: waiting — the full suite' });
  check('Codex passes a waiting line', silent(r), r.out || r.err);
  for (const [label, body] of [['empty', ''], ['blank', ' \n ']]) {
    r = substop({ last_assistant_message: body });
    check(`Codex blocks an ${label} report`, cleanJson(r)?.decision === 'block' && /missing fields/.test(cleanJson(r)?.reason),
      r.out || r.err);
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
    tiersFile?.tiers?.opus?.tier === 'strong' && tiersFile.roles.reviewer === 'opus' && tiersFile.roles.researcher === 'sonnet' &&
    tiersFile.roles.verifier === 'sonnet', tiersFile);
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
    r.code === 0 && /researcher=standard/.test(r.out) && /verifier=standard/.test(r.out) && /implementer=standard/.test(r.out) &&
    /reviewer=strong/.test(r.out) && !/Agent models here/.test(r.out), r.err || r.out);
  writeContract(project, '# Project contract\nagent-model: researcher haiku\n');
  r = skillStartup(project);
  check('Codex keeps the haiku tier for a contract that names it',
    /researcher=light/.test(r.out) && /verifier=standard/.test(r.out) && !/Agent models here/.test(r.out), r.err || r.out);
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
    ['explicit opus', { model: 'gpt-6.2-sol', reasoning_effort: 'high' }, 'gpt-6.2-sol', 162000, '160k'],
    ['explicit sonnet', { model: 'gpt-6.2-sol', reasoning_effort: 'medium' }, 'gpt-6.2-sol', 122000, '120k'],
    ['native opus', { agent_type: 'heliotrop-reviewer-strong' }, 'gpt-6.2-sol', 162000, '160k'],
    ['native sonnet', { agent_type: 'heliotrop-reviewer-standard' }, 'gpt-6.2-sol', 122000, '120k'],
    ['ambiguous id', {}, 'gpt-6.2-sol', 92000, '90k'],
    ['model id override', {}, 'gpt-6-luna', 72000, '70k'],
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
      spawn.code === 0 && measure.code === 0 && ctx(cleanJson(r)).includes('past the ~' + budget + ' backstop'), r.out || r.err);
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
  writeTranscript(main, [entry(usage(DEFAULT_MAIN + BUDGET_REPEAT_STEP))]);
  r = run('context-budget.js', noC);
  check('no contract: context-budget main silent even past the main point', silent(r), `out='${r.out}' err='${r.err}'`);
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
    '/heliotrop:helio-init creates a contract.';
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

  mainPointTests(SID, main, base);
  const sub = Object.assign({}, base, { agent_id: 'abc', agent_type: 'heliotrop:researcher' });
  subagentTests(SID, sub);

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
    '## Core rules', 'Budget {{context-budget}}; point {{main-hard}}; area {{state-dir}}; again {{context-budget}}.', '',
    '## Session start', '1. Read {{contract-path}}.', '2. Working: {{working-path}}.', '',
    '## Guidance', 'G body', ''].join('\n');
  fs.writeFileSync(path.join(fakeRoot, 'core', 'orchestrator.md'), rulesFixture);
  fs.writeFileSync(path.join(fakeRoot, 'core', 'working.md'), '# Working\n');
  const fakeWorking = path.join(fakeRoot, 'core', 'working.md');
  const expectedLine = (b, h) => `Budget ${b}; point ${h}; area .claude/heliotrop; again ${b}.`;
  const pathLines = (contractAbs, workingAbs) => `1. Read ${contractAbs}.\n2. Working: ${workingAbs}.`;
  r = run('session-start.js', { session_id: 'x', source: 'startup', cwd: plainDir }, { CLAUDE_PLUGIN_ROOT: fakeRoot });
  c = ctx(parse(r.out));
  check('placeholders replaced by the defaults, none left',
    c.includes(expectedLine(K(DEFAULT_BUDGET), K(DEFAULT_MAIN))) && !c.includes('{{'),
    JSON.stringify(c.split('\n')[5]));
  r = run('session-start.js', { session_id: 'x', source: 'startup', cwd: notesDir }, { CLAUDE_PLUGIN_ROOT: fakeRoot });
  c = ctx(parse(r.out));
  check('placeholders replaced by the contract overrides, none left',
    c.includes(expectedLine('50k', '180k')) && !c.includes('{{'), JSON.stringify(c.split('\n')[5]));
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
    c.includes(expectedLine('50k', '180k')) &&
    c.includes(pathLines(path.join(oldDir, common.CONTRACT_3X), fakeWorking)) && !c.includes('We ship on Fridays') &&
    c.endsWith(`G body\n\n${migrateLine}\n`) && j.systemMessage === migrateLine, JSON.stringify(c.slice(-160)));
  const agentO = path.join(W, 'proj', SID, 'subagents', 'agent-old3x.jsonl');
  writeTranscript(agentO, [entry(usage(55000), true)]);
  r = run('context-budget.js', Object.assign({}, sub, { agent_id: 'old3x', cwd: oldDir })); j = parse(r.out);
  check('3.x contract: context-budget reads its override', j && /~55k tokens, past the ~50k backstop/.test(ctx(j)), ctx(j).slice(0, 90));

  // Both contracts present: the canonical one wins, with no migration notice.
  const bothDir = path.join(W, 'both');
  writeContract(bothDir, CONTRACT_TEXT);
  writeContract(bothDir, '# Old contract\ncontext-budget: 10k\n', common.CONTRACT_3X);
  r = run('session-start.js', { session_id: 'x', source: 'startup', cwd: bothDir }, { CLAUDE_PLUGIN_ROOT: fakeRoot });
  j = parse(r.out); c = ctx(j);
  check('both contracts: the canonical one wins, no migration notice',
    c.includes(pathLines(path.join(bothDir, common.CONTRACT), fakeWorking)) && !c.includes('We ship on Fridays') && !c.includes('# Old contract') &&
    c.includes(expectedLine('50k', '180k')) && !c.includes('/heliotrop:helio-init') && !j.systemMessage,
    JSON.stringify(c.slice(-120)));

  // A number line that is present but invalid: its default applies, with one warning line each.
  const badDir = path.join(W, 'badnumbers');
  writeContract(badDir, '# Project contract\ncontext-budget: lots\nmain-context: 20k / 10k\n');
  r = run('session-start.js', { session_id: 'x', source: 'startup', cwd: badDir }, { CLAUDE_PLUGIN_ROOT: fakeRoot });
  j = parse(r.out); c = ctx(j);
  const warnings = ['context-budget: lots', 'main-context: 20k / 10k'].map((l) => `Contract line ignored, invalid value (the default applies): ${l}`);
  check('invalid number lines: defaults apply, one warning each after the rules, also to the user',
    c.includes(expectedLine(K(DEFAULT_BUDGET), K(DEFAULT_MAIN))) &&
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
    c.includes(expectedLine(K(DEFAULT_BUDGET), K(DEFAULT_MAIN))) &&
    c.endsWith(`G body\n\n${emptyNotice}\n`) && j.systemMessage === emptyNotice &&
    emptyNotice.length <= 300, JSON.stringify(c.slice(-200)));

  // The real orchestrator rules, without CLAUDE_PLUGIN_ROOT (resolved from the hook's own path). Tolerant: the
  // rules may not contain placeholders yet; when they do, the defaults and paths must appear in their place.
  const realCore = path.resolve(HOOKS, '..', 'core');
  const realRules = fs.readFileSync(path.join(realCore, 'orchestrator.md'), 'utf8').trimEnd();
  r = run('session-start.js', { session_id: 'x', source: 'startup', cwd: plainDir });
  c = ctx(parse(r.out));
  const hasPlaceholders = /\{\{(context-budget|main-hard|contract-path|working-path|state-dir)\}\}/.test(realRules);
  const realExpected = realRules.split('{{context-budget}}').join(K(DEFAULT_BUDGET)).split('{{main-hard}}').join(K(DEFAULT_MAIN))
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

  returnFormatTests(SID, main);
  agentModelTests(SID);
  directionGuardTests(SID);
  archiveTests();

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

// A preload that moves a hook's clock forward, so that "later" needs no waiting and no knowledge of the hook's state.
const CLOCK = path.join(ROOT, 'clock.js');
fs.writeFileSync(CLOCK, 'const now = Date.now; const offset = Number(process.env.FAKE_OFFSET_MS); Date.now = () => now() + offset;\n');
const later = (ms) => ({ NODE_OPTIONS: `--require "${CLOCK.split(path.sep).join('/')}"`, FAKE_OFFSET_MS: String(ms) });
const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;
const ago = (minutes) => new Date(Date.now() - minutes * MINUTE).toISOString();

function mainPointTests(SID, main, base) {
  const assistant = (tokens) => entry(usage(tokens));
  const human = (minutes, content = 'hi') => ({ type: 'user', timestamp: ago(minutes), origin: { kind: 'human' }, message: { content } });
  const at = K(DEFAULT_MAIN);
  const head = (tokens, point = DEFAULT_MAIN) => `Main context: ~${K(tokens)} tokens, past the ~${K(point)} point`;
  const PRESENT = 'mention it once, in one sentence, and work on';
  const CLOSE = 'finish the current topic, close through `helio-end` and start no further queue item';
  const presentText = (tokens, point) => `${head(tokens, point)}. The user is present: ${PRESENT}.`;
  const silentText = (tokens, minutes, point) => `${head(tokens, point)}. The user has been silent for ${minutes} minutes: ${CLOSE}.`;
  const unknownText = (tokens, point) => `${head(tokens, point)}. If the user wrote within the last 30 minutes, ${PRESENT}; otherwise ${CLOSE}.`;
  const isPresent = (text) => text.includes('The user is present');
  const isSilent = (text) => /The user has been silent for \d+ minutes/.test(text);
  const isUnknown = (text) => text.includes('If the user wrote within the last');

  let count = 0;
  // A fresh session whose transcript holds `records`; returns a function that runs the hook on it.
  const session = (records, cwd = plainDir) => {
    const id = `main-case-${count++}`;
    const file = path.join(W, 'proj', `${id}.jsonl`);
    const write = (list) => writeTranscript(file, list.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))));
    write(records);
    const call = (extraEnv) => {
      const r = run('context-budget.js', Object.assign({}, base, { session_id: id, transcript_path: file, cwd }), extraEnv);
      const j = parse(r.out);
      return { r, j, text: ctx(j), user: (j && j.systemMessage) || '' };
    };
    return Object.assign(call, { id, file, write });
  };

  // The point, and the sidechain that must not count.
  let call = session([human(1), assistant(DEFAULT_MAIN - 1), entry(usage(DEFAULT_MAIN * 3), true)]);
  let x = call();
  check('main below the point: silent (sidechain skipped)', silent(x.r), x.r.out || x.r.err);

  call = session([human(2), assistant(DEFAULT_MAIN)]);
  x = call();
  check('main at the point, user present: the exact present form for model and user',
    x.text === presentText(DEFAULT_MAIN) && x.user === `${head(DEFAULT_MAIN)}.` && x.text.length <= 300, x.r.out || x.r.err);
  call.write([human(2), assistant(DEFAULT_MAIN * 2)]);
  x = call();
  check('main present form is not repeated, however far the context grows', silent(x.r), x.r.out || x.r.err);
  x = call(later(10 * MINUTE));
  check('main user silent for 12 minutes after the present form: nothing', silent(x.r), x.r.out || x.r.err);
  x = call(later(30 * MINUTE));
  check('main user silent for 30+ minutes after the present form: the unattended form once',
    x.text === silentText(DEFAULT_MAIN * 2, 32) && x.user === `${head(DEFAULT_MAIN * 2)}; finishing the current topic and closing the session.`,
    x.r.out || x.r.err);
  x = call(later(31 * MINUTE));
  const again = call(later(600 * MINUTE));
  check('main nothing follows the unattended form', silent(x.r) && silent(again.r), x.r.out + again.r.out);

  call = session([human(2), assistant(DEFAULT_MAIN)]);
  call();
  call.write([human(2), human(-35), assistant(DEFAULT_MAIN)]); // the user writes again 35 minutes from now
  x = call(later(40 * MINUTE));
  check('main a user who wrote again stays present (measured from the last message)', silent(x.r), x.r.out || x.r.err);
  x = call(later(70 * MINUTE));
  check('main silence after that later message still gets the unattended form', x.text === silentText(DEFAULT_MAIN, 35), x.r.out || x.r.err);

  call = session([human(45), assistant(DEFAULT_MAIN)]);
  x = call();
  check('main user already silent: the unattended form directly', x.text === silentText(DEFAULT_MAIN, 45) && x.text.length <= 300,
    x.r.out || x.r.err);
  call.write([human(45), human(0), assistant(DEFAULT_MAIN * 2)]);
  x = call(later(120 * MINUTE));
  check('main after the unattended form nothing is said again, also when the user returned', silent(x.r), x.r.out || x.r.err);

  x = session([human(29), assistant(DEFAULT_MAIN)])();
  check('main silent for 29 minutes counts as present', isPresent(x.text), x.r.out || x.r.err);
  x = session([human(30), assistant(DEFAULT_MAIN)])();
  check('main silent for 30 minutes counts as away', isSilent(x.text), x.r.out || x.r.err);
  const note = (ms) => (common.contextNotice('', DEFAULT_MAIN, false, '', -1, () => ms) || {}).context || '';
  check('main silence boundary to the millisecond',
    isSilent(note(USER_SILENT_MS)) && isPresent(note(USER_SILENT_MS - 1)), note(USER_SILENT_MS - 1));

  call = session([assistant(DEFAULT_MAIN)]);
  x = call();
  check('main time unknown (no user record): the exact combined form',
    x.text === unknownText(DEFAULT_MAIN) && x.user === `${head(DEFAULT_MAIN)}.` && x.text.length <= 300, x.r.out || x.r.err);
  x = call(later(120 * MINUTE));
  check('main time unknown: said once only', silent(x.r), x.r.out || x.r.err);
  x = session([{ type: 'user', origin: { kind: 'human' }, message: { content: 'hi' } }, assistant(DEFAULT_MAIN)])();
  check('main time unknown (undated user record): the combined form', isUnknown(x.text), x.r.out || x.r.err);

  // Records that are not the user: after a message 45 minutes old, one of these written now changes nothing.
  const result = [{ type: 'tool_result', tool_use_id: 't', content: 'ok' }];
  const user = (content, extra) => Object.assign({ type: 'user', message: { content } }, extra);
  const queued = (extra, prompt = 'do it') => ({ type: 'attachment',
    attachment: Object.assign({ type: 'queued_command', commandMode: 'prompt', prompt }, extra) });
  const HUMAN = { origin: { kind: 'human' } };
  const hostTexts = ['<system-reminder>x</system-reminder>', '<task-notification>x', '<agent-message from="a">x',
    '<local-command-stdout>x', '<local-command-caveat>x', '<user-prompt-submit-hook>x', '[Request interrupted by user]',
    'Another Claude session sent a message: x', 'Stop hook feedback: x', 'This session is being continued from a previous one'];
  const notUser = [
    ['tool result', user(result)],
    ['tool result with other tool data', user(result, { toolUseResult: { stdout: 'x' } })],
    ['meta record', user('Base directory for this skill', { isMeta: true })],
    ['meta record with a human origin', user('x', { isMeta: true, ...HUMAN })],
    ['compaction summary', user('Summary', { isCompactSummary: true })],
    ['sidechain record', user('x', { isSidechain: true, ...HUMAN })],
    ['task notification origin', user('done', { origin: { kind: 'task-notification' } })],
    ['peer origin', user('hello', { origin: { kind: 'peer' } })],
    ['queued task notification', queued({ commandMode: 'task-notification', origin: { kind: 'task-notification' } })],
    ['queued peer prompt', queued({ origin: { kind: 'peer' } })],
    ['queued meta prompt', queued({ isMeta: true, ...HUMAN })],
    ['queued host text without origin', queued({}, '<system-reminder>x')],
    ['question that timed out', user(result, { toolUseResult: { questions: [{ question: 'q' }], answers: {}, afkTimeoutMs: 60000 } })],
    ['question that timed out with a default answer', user(result,
      { toolUseResult: { questions: [{ question: 'q' }], answers: { q: 'a' }, afkTimeoutMs: 60000 } })],
    ['tool result quoting a rejection', user([{ type: 'tool_result', tool_use_id: 't', content: 'log: the user said: no' }])],
    ['tool result quoting a plan approval', user([{ type: 'tool_result', tool_use_id: 't', content: '1: User has approved your plan' }])],
    ['reminder blocks alone', user([{ type: 'text', text: '<system-reminder>a</system-reminder>' },
      { type: 'text', text: '<system-reminder>b</system-reminder>' }])],
    ['other attachment', { type: 'attachment', attachment: { type: 'hook_additional_context', content: ['"user"'] } }],
    ['assistant text', { type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text: '"user"' }] } }],
    ['host text in blocks', user([{ type: 'text', text: '<task-notification>x' }])],
    ...hostTexts.map((text) => [`host text ${text.slice(0, 24)}`, user(text)]),
  ];
  for (const [label, record] of notUser) {
    x = session([human(45), Object.assign({ timestamp: ago(0) }, record), assistant(DEFAULT_MAIN)])();
    check(`main not a user message: ${label}`, x.text === silentText(DEFAULT_MAIN, 45), x.r.out || x.r.err);
  }
  const fromTheUser = [
    ['human message in content blocks', user([{ type: 'text', text: 'hi' }], HUMAN)],
    ['queued prompt typed while the agent worked', queued(HUMAN)],
    ['queued prompt without origin', queued({})],
    ['answer to a question', user(result, { toolUseResult: { questions: [{ question: 'q' }], answers: { q: 'a' } } })],
    ['plain text without origin', user('please continue')],
    ['typed command without origin', user('<command-name>/compact</command-name>')],
    ['pasted image alone', user([{ type: 'image', source: {} }])],
    ['typed reply to a question', user(result, { toolUseResult: { questions: [{ question: 'q' }], answers: {}, response: 'later' } })],
    ['plan approval', user([{ type: 'tool_result', tool_use_id: 't', content: 'User has approved your plan. You can now start coding.' }])],
    ['rejection with a comment', user([{ type: 'tool_result', tool_use_id: 't', is_error: true,
      content: "The user doesn't want to proceed with this tool use. The tool use was rejected. To tell you how to proceed, the user said:\nstop" }])],
    ['words behind a reminder block, without origin', user([{ type: 'text', text: '<system-reminder>x</system-reminder>' },
      { type: 'text', text: 'real words' }])],
  ];
  for (const [label, record] of fromTheUser) {
    x = session([human(45), Object.assign({ timestamp: ago(1) }, record), assistant(DEFAULT_MAIN)])();
    check(`main a user message: ${label}`, isPresent(x.text), x.r.out || x.r.err);
  }

  const big = user([{ type: 'tool_result', tool_use_id: 't', content: 'x'.repeat(2 * 1024 * 1024) }]);
  x = session([human(45), big, assistant(DEFAULT_MAIN)])();
  check('main the user message is found before megabytes of tool results', x.text === silentText(DEFAULT_MAIN, 45), x.r.out.slice(0, 200));
  x = session([assistant(1000), human(45, 'ż'.repeat(1500 * 1024)), assistant(DEFAULT_MAIN)])();
  check('main a user message longer than a read block is found', x.text === silentText(DEFAULT_MAIN, 45), x.r.out.slice(0, 200));

  // `main-context:`: one value or a pair whose second value counts.
  const pointCase = (label, line, point) => {
    const dir = path.join(W, `point-${label}`);
    writeContract(dir, `# Project contract\n${line}\n`);
    const under = session([human(1), assistant(point - 1000)], dir)();
    const over = session([human(1), assistant(point)], dir)();
    check(`main point ${label}: silent below ${K(point)}, said at it`,
      silent(under.r) && over.text === presentText(point, point), under.r.out + over.r.out + over.r.err);
  };
  pointCase('single', 'main-context: 30k', 30000);
  pointCase('pair', 'main-context: 30k / 40k', 40000);
  pointCase('underscored', 'main-context: 100_000', 100000);
  for (const [label, value] of [['words', 'lots'], ['descending', '40k / 30k'], ['triple', '10k / 20k / 30k'], ['zero', '0'],
    ['empty', ''], ['half', '30k /']]) {
    const text = `main-context: ${value}\n`;
    check(`main-context ${label}: the default applies and the line is reported`,
      common.readMainPoint(text) === DEFAULT_MAIN && common.invalidNumberLines(text).length === 1,
      `${common.readMainPoint(text)} ${JSON.stringify(common.invalidNumberLines(text))}`);
  }
  pointCase('invalid', 'main-context: 40k / 30k', DEFAULT_MAIN);
  const indented = path.join(W, 'point-indented');
  writeContract(indented, '# Project contract\n  main-context: 10k\n');
  x = session([human(1), assistant(100000)], indented)();
  check('main-context not at line start is ignored', silent(x.r), x.r.out || x.r.err);

  // A compaction resets the notice; a subagent call leaves it alone. Uses the shared session.
  writeTranscript(main, [JSON.stringify(human(1)), assistant(DEFAULT_MAIN)]);
  let r = run('context-budget.js', base);
  check('main shared session is told', isPresent(ctx(parse(r.out))), r.out || r.err);
  writeTranscript(path.join(W, 'proj', SID, 'subagents', 'agent-mainside.jsonl'), [entry(usage(DEFAULT_BUDGET), true)]);
  r = run('context-budget.js', Object.assign({}, base, { agent_id: 'mainside' }));
  const after = run('context-budget.js', base);
  check('main a subagent call leaves the main notice state', /^Context budget:/.test(ctx(parse(r.out))) && silent(after), r.out + after.out);
  run('session-start.js', { session_id: SID, source: 'compact', cwd: plainDir, hook_event_name: 'SessionStart' });
  const st = readJson(path.join(STATE, `main-${SID}.json`));
  check('compact resets level, no cache field', st && st.level === -1 && !('cacheNotice' in st), JSON.stringify(st));
  const cached = usage(20000);
  cached.cache_creation = { ephemeral_5m_input_tokens: 3000, ephemeral_1h_input_tokens: 0 };
  x = session([entry(cached)])();
  check('5-minute cache write: no notice', silent(x.r), x.r.out || x.r.err);
  writeTranscript(main, [JSON.stringify(human(1)), assistant(DEFAULT_MAIN + 10000)]);
  r = run('context-budget.js', base);
  check('main after a compaction the point is said again', ctx(parse(r.out)) === presentText(DEFAULT_MAIN + 10000), r.out || r.err);
  check('main point defaults to 200k', DEFAULT_MAIN === 200000 && at === '200k', String(DEFAULT_MAIN));
}

function subagentTests(SID, sub) {
  const file = (id) => path.join(W, 'proj', SID, 'subagents', `agent-${id}.jsonl`);
  const at = (id, tokens, cwd = plainDir, model) => {
    writeTranscript(file(id), [JSON.stringify({ type: 'assistant', isSidechain: true,
      message: { role: 'assistant', model, usage: usage(tokens) } })]);
    const r = run('context-budget.js', Object.assign({}, sub, { agent_id: id, cwd }));
    const j = parse(r.out);
    return { r, j, text: ctx(j) };
  };
  const notice = (tokens, budget) => `Context budget: ~${K(tokens)} tokens, past the ~${K(budget)} backstop. Estimate what is left: ` +
    'up to about 15 turns, finish it; more, close the coherent piece you are in and return `Status: partial` with the rest ' +
    '(helio-protocol, Budget).';
  const keep = 'Do not cut checks or tests the brief requires to save tokens (helio-protocol, Budget).';
  const half = (tokens, budget) => `Context note: ~${K(tokens)} tokens, half of your ~${K(budget)} budget; not a stop signal. ` +
    `Finish the brief's items already started, read only what they need and open no side topics. ${keep}`;
  const late = (tokens, budget) => `Context note: ~${K(tokens)} tokens, three quarters of your ~${K(budget)} budget; not a ` +
    'stop signal. Close what is started and begin no new item; if the rest is clearly more than the budget leaves, ' +
    `return \`Status: partial\` with a handover of what is left. ${keep}`;

  check('subagent backstop defaults to 200k, repeated every 50k', DEFAULT_BUDGET === 200000 && BUDGET_REPEAT_STEP === 50000,
    `${DEFAULT_BUDGET} ${BUDGET_REPEAT_STEP}`);
  let x = at('abc', DEFAULT_BUDGET / 2 - 1000);
  check('subagent below half the backstop: silent', silent(x.r), x.r.out || x.r.err);
  x = at('abc', DEFAULT_BUDGET / 2);
  check('subagent at half the backstop: the exact note, for the model only',
    x.text === half(100000, DEFAULT_BUDGET) && !x.j.systemMessage, x.r.out || x.r.err);
  x = at('abc', 149000);
  check('subagent half note is said once', silent(x.r), x.r.out || x.r.err);
  x = at('abc', 150000);
  check('subagent at three quarters: the exact note', x.text === late(150000, DEFAULT_BUDGET), x.r.out || x.r.err);
  x = at('abc', DEFAULT_BUDGET - 1000);
  check('subagent three quarters note is said once', silent(x.r), x.r.out || x.r.err);
  x = at('both', 160000);
  const after = at('both', 170000);
  check('subagent that jumps both points gets only the later note', x.text === late(160000, DEFAULT_BUDGET) && silent(after.r),
    x.r.out + after.r.out);
  x = at('abc', DEFAULT_BUDGET);
  check('subagent at the backstop: the exact notice, for the model only',
    x.text === notice(DEFAULT_BUDGET, DEFAULT_BUDGET) && !x.j.systemMessage, x.r.out || x.r.err);
  x = at('abc', DEFAULT_BUDGET + BUDGET_REPEAT_STEP - 1000);
  check('subagent no repeat within the first step', silent(x.r), x.r.out || x.r.err);
  for (const step of [1, 2]) {
    const tokens = DEFAULT_BUDGET + step * BUDGET_REPEAT_STEP;
    x = at('abc', tokens);
    check(`subagent repeats ${step} step(s) past the backstop: close and return partial`, isClosingNotice(x.text, tokens, DEFAULT_BUDGET), x.r.out || x.r.err);
    x = at('abc', tokens + 10000);
    check(`subagent no further repeat inside step ${step}`, silent(x.r), x.r.out || x.r.err);
  }
  x = at('jump', DEFAULT_BUDGET + 6 * BUDGET_REPEAT_STEP);
  const next = at('jump', DEFAULT_BUDGET + 6 * BUDGET_REPEAT_STEP + 1000);
  check('subagent that jumps several steps is told once', /^Context budget:/.test(x.text) && silent(next.r), x.r.out + next.r.out);

  x = at('def', 24000, notesDir);
  check('subagent below half a contract backstop: silent', silent(x.r), x.r.out || x.r.err);
  x = at('def', 26000, notesDir);
  check('subagent notes follow a contract override', x.text === half(26000, 50000), x.text);
  x = at('def', 38000, notesDir);
  check('subagent second note follows a contract override', x.text === late(38000, 50000), x.text);
  x = at('def', 55000, notesDir);
  check('subagent with a contract override of the backstop', x.text === notice(55000, 50000), x.text);
  x = at('def', 99000, notesDir);
  const step = at('def', 100000, notesDir);
  check('subagent override repeats by 50k from its own backstop', silent(x.r) && isClosingNotice(step.text, 100000, 50000), step.text);
  x = at('sub', 55000, deepDir);
  check('contract found from a subdirectory cwd (context-budget)', x.text === notice(55000, 50000), x.text);

  const modelDir = path.join(W, 'permodel');
  writeContract(modelDir, '# Project contract\ncontext-budget: opus 150k, sonnet 60k, 40k\n');
  for (const [id, model, budget] of [['opus', 'claude-opus-4-5', 150000], ['sonnet', 'claude-sonnet-4-5', 60000],
    ['haiku', 'claude-haiku-4-5', 40000]]) {
    const under = at(`pm-${id}`, budget - 1000, modelDir, model);
    x = at(`pm-${id}`, budget + 1000, modelDir, model);
    check(`per-model backstop: ${model} gets ${K(budget)}`,
      under.text === late(budget - 1000, budget) && x.text === notice(budget + 1000, budget), under.text + x.text);
  }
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
  const indentDir = path.join(W, 'indented');
  writeContract(indentDir, '# Project contract\n  context-budget: 50k\n');
  x = at('ghi', 100000, indentDir);
  check('override not at line start ignored (default backstop)', x.text === half(100000, DEFAULT_BUDGET), x.r.out || x.r.err);
}

function returnFormatTests(SID, main) {
  const good = common.RETURN_FIELDS.map((f) => `${f}: none`).join('\n');
  const bad = 'Status: done\nResult: ok';
  const lines = (n) => good + '\n' + Array.from({ length: n - common.RETURN_FIELDS.length }, (_, i) => `note ${i}`).join('\n');
  const chars = (n) => good + 'x'.repeat(n - good.length);
  const base = { session_id: SID, transcript_path: main, cwd: plainDir, agent_type: 'heliotrop:implementer' };
  const handback = (agent_id, message, extra, extraEnv) => run('return-format.js', Object.assign({}, base, {
    hook_event_name: 'PreToolUse', tool_name: 'SubagentHandback', agent_id, tool_input: { message },
  }, extra), extraEnv);
  const denial = (r) => {
    const out = cleanJson(r)?.hookSpecificOutput;
    return out?.hookEventName === 'PreToolUse' && out.permissionDecision === 'deny' && !('updatedInput' in out)
      ? out.permissionDecisionReason : '';
  };

  check('return limits: target 12 / 1200, rejected above 4000 characters',
    [RETURN_MAX_LINES, RETURN_MAX_CHARS, RETURN_REJECT_CHARS].join() === '12,1200,4000', 'constants');
  let r = handback('h-good', good);
  check('handback: valid the first time passes', silent(r), r.out || r.err);
  r = handback('h-fix', bad);
  check('handback: a malformed report is denied with the reason',
    denial(r).startsWith('Return format (helio-protocol, Return): ') && /missing fields: Versions/.test(denial(r)), r.out || r.err);
  r = handback('h-fix', good);
  check('handback: the corrected report passes', silent(r), r.out || r.err);
  const first = handback('h-twice', bad);
  r = handback('h-twice', bad);
  check('handback: denied once only, the second malformed report passes', denial(first) !== '' && silent(r), first.out + r.out);
  r = handback('h-other', bad);
  check('handback: each agent has its own correction', denial(r) !== '', r.out || r.err);
  for (const [label, body] of [['40 lines', lines(40)], ['2186 characters', chars(2186)],
    ['4000 characters', chars(4000)], ['a fenced valid report', '```\n' + good + '\n```']]) {
    r = handback(`h-pass-${label.replace(/ /g, '-')}`, body);
    check(`handback: ${label} passes`, silent(r), r.out || r.err);
  }
  r = handback('h-long', chars(4001));
  check('handback: 4001 characters are denied', /4001 characters \(target 1200, rejected above 4000\)/.test(denial(r)), r.out || r.err);
  r = handback('h-long', chars(4001));
  check('handback: the same agent is not refused for length twice', silent(r), r.out || r.err);
  const waiting = 'Status: waiting — the full test suite';
  r = handback('h-wait', waiting);
  check('handback: a waiting line is not to be handed back', /plain text/.test(denial(r)), r.out || r.err);
  r = handback('h-wait', good);
  check('handback: the full return after it passes', silent(r), r.out || r.err);
  for (const field of common.RETURN_FIELDS) {
    r = handback(`h-miss-${field.replace(/ /g, '-')}`, good.split('\n').filter((l) => !l.startsWith(`${field}:`)).join('\n'));
    check(`handback: a report without ${field} is denied`, denial(r).includes(`missing fields: ${field} (`), r.out || r.err);
  }
  for (const [label, extra] of [
    ['a non-engine agent', { agent_type: 'general-purpose' }],
    ['another plugin\'s agent', { agent_type: 'other:implementer' }],
    ['missing agent_type', { agent_type: undefined }],
    ['missing agent_id', { agent_id: undefined }],
    ['another tool', { tool_name: 'Write' }],
    ['no message', { tool_input: {} }],
    ['no contract', { cwd: bareDir }],
  ]) {
    r = handback('h-skip', bad, extra);
    check(`handback: passes with ${label}`, silent(r), r.out || r.err);
  }
  const blocked = path.join(ROOT, 'blocked-tmp');
  fs.mkdirSync(blocked);
  fs.writeFileSync(path.join(blocked, 'heliotrop-context-budget'), 'a file, not a directory');
  r = handback('h-nostate', bad, {}, { TEMP: blocked, TMP: blocked, TMPDIR: blocked });
  check('handback: passes when the correction cannot be recorded (no endless denial)', silent(r), r.out || r.err);

  r = handback('h-reason', bad);
  check('handback: the denial says the report was not delivered and to call the tool again',
    /not delivered/i.test(denial(r)) && denial(r).includes('SubagentHandback'), denial(r) || r.out || r.err);
  check('handback: the correction does not send narration into the Details document',
    !/move file lists/.test(denial(r)) && /leave out[^;.]*(;|,)?[^;]*process narration/i.test(denial(r)), denial(r));
  for (const [label, body] of [['an empty', ''], ['a blank', ' \n ']]) {
    r = handback(`h-void-${label.slice(-5)}`, body);
    check(`handback: ${label} report is denied`, denial(r) !== '', r.out || r.err);
  }

  // SubagentStop: judged only when the report was not handed back.
  const agentFile = (id) => path.join(W, 'proj', SID, 'subagents', `agent-${id}.jsonl`);
  const said = (...content) => JSON.stringify({ type: 'assistant', message: { role: 'assistant', content } });
  const text = (t) => ({ type: 'text', text: t });
  const call = { type: 'tool_use', id: 't', name: 'SubagentHandback', input: { message: good } };
  const stop = (agent_id, extra) => run('return-format.js', Object.assign({}, base, {
    hook_event_name: 'SubagentStop', agent_id, stop_hook_active: false, last_assistant_message: bad,
  }, extra));
  const blockedBy = (r) => (cleanJson(r)?.decision === 'block' ? cleanJson(r).reason : '');

  writeTranscript(agentFile('s-hb'), [said(call), said(text('Done, report delivered.'))]);
  r = stop('s-hb', { last_assistant_message: 'Done, report delivered.' });
  check('stop: nothing when a handback exists, whatever the last text', silent(r), r.out || r.err);
  r = stop('s-hb', { last_assistant_message: undefined, agent_transcript_path: agentFile('s-hb') });
  check('stop: handback found through agent_transcript_path', silent(r), r.out || r.err);
  writeTranscript(agentFile('s-none'), [said(text(bad))]);
  r = stop('s-none');
  check('stop: without a handback the last text is judged', /missing fields: Versions/.test(blockedBy(r)), r.out || r.err);
  r = stop('s-none', { last_assistant_message: undefined });
  check('stop: reads the return from the agent transcript', blockedBy(r) !== '', r.out || r.err);
  r = stop('s-none', { last_assistant_message: chars(4001) });
  check('stop: a grossly long return is sent back', /characters \(target/.test(blockedBy(r)), r.out || r.err);
  r = stop('s-none', { last_assistant_message: chars(4001) });
  check('stop: a later long return of the same agent passes', silent(r), r.out || r.err);
  for (const line of ['Status: waiting — cmake --build', '**Status:** waiting - the suite', '```\nStatus: waiting — tests\n```']) {
    r = stop('s-none', { last_assistant_message: line });
    check(`stop: the waiting line passes: ${line.split('\n').join(' ')}`, silent(r), r.out || r.err);
  }
  for (const value of ['Status: waiting', 'Status: waiting — tests\nResult: ok', 'Waiting for the tests.']) {
    r = stop('s-none', { last_assistant_message: value });
    check(`stop: not a waiting line: ${value.split('\n').join(' ')}`, /missing fields/.test(blockedBy(r)) &&
      blockedBy(r).includes('Status: waiting — <what runs>'), r.out || r.err);
  }
  writeTranscript(agentFile('s-wait'), [said(Object.assign({}, call, { input: { message: 'Status: waiting — tests' } })),
    JSON.stringify({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 't', is_error: true, content: 'denied' }] } })]);
  r = stop('s-wait', { last_assistant_message: 'Status: waiting — tests' });
  check('stop: a waiting line after a refused waiting hand-back passes', silent(r), r.out || r.err);
  r = stop('s-none', { last_assistant_message: good });
  check('stop: a return in the skeleton passes', silent(r), r.out || r.err);
  r = stop('s-none', { stop_hook_active: true });
  check('stop: the second stop passes', silent(r), r.out || r.err);
  for (const [label, value] of [['an empty', ''], ['a blank', ' \n\n ']]) {
    r = stop('s-none', { last_assistant_message: value });
    check(`stop: ${label} last message is ignored`, silent(r), r.out || r.err);
  }
  writeTranscript(agentFile('s-empty'), [said(text('  '))]);
  r = stop('s-empty', { last_assistant_message: undefined });
  check('stop: a transcript with only empty text is ignored', silent(r), r.out || r.err);
  // A handback that did not reach the caller does not silence the check.
  const result = (failure) => {
    const body = failure === 'error' ? { content: 'denied', is_error: true } : { content: [{ type: 'text',
      text: JSON.stringify({ success: failure !== 'success false', message: 'x' }) }] };
    return JSON.stringify({ type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 't', ...body }] },
      toolUseResult: failure === 'error' ? 'Error: denied' : { success: failure !== 'success false', message: 'x' } });
  };
  for (const failure of ['error', 'success false']) {
    let id;
    for (const [label, last] of [['malformed plain text', bad], ['a well-formed plain text', good]]) {
      id = `s-undelivered-${failure.replace(' ', '-')}-${last === good ? 'good' : 'bad'}`;
      writeTranscript(agentFile(id), [said(call), result(failure), said(text(last))]);
      r = stop(id, { last_assistant_message: last });
      check(`stop: after a handback refused with ${failure}, ${label} is not lost`, blockedBy(r) !== '', r.out || r.err);
    }
    r = stop(id, { last_assistant_message: good });
    check(`stop: a handback refused with ${failure} is sent back once per agent`, silent(r), r.out || r.err);
    r = stop(id, { last_assistant_message: bad, stop_hook_active: true });
    check(`stop: after a handback refused with ${failure}, the second stop passes`, silent(r), r.out || r.err);
    writeTranscript(agentFile(id), [said(call), result(failure), said(call), result('none'), said(text('Delivered.'))]);
    r = stop(id, { last_assistant_message: 'Delivered.' });
    check(`stop: refused with ${failure} and then delivered: nothing`, silent(r), r.out || r.err);
  }
  r = stop('s-none', { agent_type: 'general-purpose' });
  check('stop: a non-engine agent is not checked', silent(r), r.out || r.err);
  r = stop('s-none', { cwd: bareDir });
  check('stop: no contract, silent', silent(r), r.out || r.err);
}

function agentModelTests(SID) {
  const amDir = path.join(W, 'agentmodel');
  writeContract(amDir, '# Project contract\nagent-model: researcher sonnet, verifier Sonnet, default opus # note\n');
  const amOne = path.join(W, 'agentmodel-one');
  writeContract(amOne, '# Project contract\nagent-model: researcher haiku\n');
  const amBad = path.join(W, 'agentmodel-bad');
  writeContract(amBad, '# Project contract\nagent-model: researcher sonnet, nosuchagent opus\n');
  const amNone = path.join(W, 'agentmodel-none');
  writeContract(amNone, '# Project contract\ncontext-budget: 50k\n');
  const call = (cwd, input) => run('agent-model.js', { session_id: SID, cwd, hook_event_name: 'PreToolUse', tool_name: 'Agent', tool_input: input });
  const brief = { subagent_type: 'heliotrop:researcher', description: 'd', prompt: 'p' };
  const denied = (cwd, type, model) => {
    const r = call(cwd, { ...brief, subagent_type: `heliotrop:${type}` });
    const out = cleanJson(r)?.hookSpecificOutput;
    check(`agent-model: ${type} without a model is denied, naming ${model}, input untouched`,
      out?.hookEventName === 'PreToolUse' && out.permissionDecision === 'deny' && !('updatedInput' in out) &&
      out.permissionDecisionReason.includes(`\`model: ${model}\``) && out.permissionDecisionReason.includes(`heliotrop:${type}`),
      r.out || r.err);
  };
  denied(amDir, 'researcher', 'sonnet');
  denied(amDir, 'verifier', 'sonnet');
  denied(amDir, 'reviewer', 'opus');
  denied(amOne, 'researcher', 'haiku');
  for (const [label, cwd, input] of [
    ['an explicit model, even another one', amDir, { ...brief, model: 'haiku' }],
    ['the named model', amDir, { ...brief, model: 'sonnet' }],
    ['a non-engine agent', amDir, { ...brief, subagent_type: 'general-purpose' }],
    ['an agent the contract does not cover', amOne, { ...brief, subagent_type: 'heliotrop:reviewer' }],
    ['no override', amNone, brief],
    ['no contract', bareDir, brief],
    ['a malformed line', amBad, brief],
  ]) {
    const r = call(cwd, input);
    check(`agent-model: passes with ${label}`, silent(r), r.out || r.err);
  }
  let r = run('agent-model.js', { cwd: amDir, tool_name: 'Agent' });
  check('agent-model: input without tool_input is silent', silent(r), r.out || r.err);

  const start = (cwd, source = 'startup') => ctx(cleanJson(run('session-start.js',
    { session_id: 'am', source, cwd, hook_event_name: 'SessionStart' })));
  const lineOf = (list) => `Agent models here (contract \`agent-model:\`), pass \`model\` in every engine agent call: ${list}.`;
  const lastLine = (s) => s.trimEnd().split('\n').pop();
  const listed = lineOf('doc-writer opus, implementer opus, researcher sonnet, reviewer opus, test-writer opus, verifier sonnet');
  let out = start(amDir);
  check('session start lists the effective model of every engine agent, last', lastLine(out) === listed, lastLine(out));
  out = start(amDir, 'compact');
  check('session start lists the models again after a compaction', lastLine(out) === listed, lastLine(out));
  out = start(amOne);
  check('session start fills agents the contract does not cover from their own defaults',
    lastLine(out) === lineOf('doc-writer sonnet, implementer sonnet, researcher haiku, reviewer opus, test-writer sonnet, verifier sonnet'),
    lastLine(out));
  for (const [label, cwd] of [['without an override', amNone], ['with a malformed line', amBad]]) {
    out = start(cwd);
    check(`session start has no model list ${label}`, out !== '' && !out.includes('Agent models here'), lastLine(out));
  }
  check('session start warns about a malformed agent-model line', /Contract line ignored.*agent-model:/.test(start(amBad)), 'warning');
  check('real rules with a model list stay within 8000 characters', start(amDir).length <= 8000, String(start(amDir).length));

  for (const [i, value] of ['claude-opus-5-6', 'inherit', 'opuss'].entries()) {
    const dir = path.join(W, `agentmodel-unusable-${i}`);
    writeContract(dir, `# Project contract\nagent-model: default ${value}\n`);
    r = call(dir, brief);
    check(`agent-model: ${value} never denies a call`, silent(r), r.out || r.err);
    out = start(dir);
    check(`session start does not tell the orchestrator to pass ${value}`,
      out !== '' && !new RegExp(`Agent models here[^\\n]*${value}`).test(out), lastLine(out));
    check(`session start warns that ${value} is ignored`,
      out.includes(`Contract \`agent-model:\` value ignored, the agent's own default applies: ${value}`), out.slice(-250));
  }
  const mixed = path.join(W, 'agentmodel-mixed');
  writeContract(mixed, '# Project contract\nagent-model: researcher opuss, default fable\n');
  r = call(mixed, brief);
  check('agent-model: an unusable value for one agent never denies that agent', silent(r), r.out || r.err);
  denied(mixed, 'reviewer', 'fable');

  const agents = path.join(path.dirname(HOOKS), 'agents');
  const defaults = Object.fromEntries(common.ENGINE_AGENTS.map((n) =>
    [n, /^model: (\S+)$/m.exec(fs.readFileSync(path.join(agents, `${n}.md`), 'utf8'))?.[1]]));
  check('agent defaults are sonnet or opus; researcher and verifier are sonnet',
    Object.values(defaults).every((m) => m === 'sonnet' || m === 'opus') && defaults.researcher === 'sonnet' &&
    defaults.verifier === 'sonnet', JSON.stringify(defaults));

  const registered = (readJson(path.join(HOOKS, 'hooks.json'))?.hooks?.PreToolUse || []);
  for (const [tool, script] of [['Agent', 'agent-model.js'], ['SubagentHandback', 'return-format.js']]) {
    check(`hooks.json runs ${script} before ${tool}`, registered.some((g) => g.matcher.split('|').includes(tool) &&
      g.hooks.some((h) => h.args?.[0]?.endsWith(`/${script}`))), JSON.stringify(registered));
  }
}

function directionGuardTests(SID) {
  const DOC = 'docs/Direction Plan.md';
  const dir = path.join(W, 'direction');
  writeContract(dir, `# Project contract\ndirection-document: ${DOC} # note\n`);
  const plain = path.join(W, 'direction-plain'); // a name a shell command needs no quotes for
  writeContract(plain, '# Project contract\ndirection-document: .\\docs\\direction.md\n');
  const call = (cwd, tool_name, tool_input, extra) => run('direction-guard.js',
    { session_id: SID, cwd, hook_event_name: 'PreToolUse', tool_name, tool_input, ...extra });
  const asks = (r, doc) => {
    const out = cleanJson(r)?.hookSpecificOutput;
    return out?.hookEventName === 'PreToolUse' && out.permissionDecision === 'ask' && !('updatedInput' in out) &&
      out.permissionDecisionReason.includes(doc);
  };

  // File tools: the document in the project, in a worktree or slot, and in other spellings.
  const target = path.join(dir, 'docs', 'Direction Plan.md');
  const slot = path.join(dir, '.claude', 'slots', 'slot1', 'docs', 'Direction Plan.md');
  const elsewhere = path.join(ROOT, 'worktrees', 'topic', 'docs', 'Direction Plan.md');
  for (const [label, tool, input, extra] of [
    ['Edit', 'Edit', { file_path: target, old_string: 'a', new_string: 'b' }],
    ['Write', 'Write', { file_path: target, content: 'x' }],
    ['MultiEdit', 'MultiEdit', { file_path: target, edits: [] }],
    ['NotebookEdit', 'NotebookEdit', { notebook_path: target, new_source: 'x' }],
    ['a subagent', 'Edit', { file_path: target }, { agent_id: 'a', agent_type: 'heliotrop:doc-writer' }],
    ['a slot in the project', 'Edit', { file_path: slot }],
    ['a worktree outside the project', 'Edit', { file_path: elsewhere }],
    ['another letter case', 'Edit', { file_path: target.toUpperCase() }],
    ['forward slashes and dots', 'Edit', { file_path: `${dir.split(path.sep).join('/')}/src/../docs/Direction Plan.md` }],
    ['a relative path', 'Edit', { file_path: DOC }],
  ]) {
    const r = call(dir, tool, input, extra);
    check(`direction: asks before a file tool changes the document: ${label}`, asks(r, DOC), r.out || r.err);
  }
  for (const [label, cwd, input] of [
    ['another file', dir, { file_path: path.join(dir, 'docs', 'other.md') }],
    ['the same name in another folder', dir, { file_path: path.join(dir, 'Direction Plan.md') }],
    ['a longer name', dir, { file_path: path.join(dir, 'docs', 'Old Direction Plan.md') }],
    ['no contract', bareDir, { file_path: target }],
    ['no direction-document line', plainDir, { file_path: target }],
  ]) {
    const r = call(cwd, 'Edit', input);
    check(`direction: silent for a file tool with ${label}`, silent(r), r.out || r.err);
  }

  for (const command of [
    'Set-Content docs/direction.md x', 'Set-Content -Path "docs\\direction.md" -Value x', 'Remove-Item docs/direction.md',
    'echo x > docs/direction.md', 'cat other.md >> "docs/direction.md"', 'cd docs; Set-Content Direction.md x',
    "sed -i 's/a/b/' docs/direction.md", 'cp a.md docs/direction.md', 'python tools/fix.py docs/direction.md',
    "$p = 'docs/direction.md'; Set-Content $p x", "[IO.File]::WriteAllText('docs/direction.md', 'x')",
    '(Get-Content docs/direction.md) -replace "a", "b" | Set-Content docs/direction.md',
    'Get-Content docs/direction.md; Set-Content docs/direction.md x', 'cat docs/direction.md && rm docs/direction.md',
    'Get-ChildItem docs/direction.md | Remove-Item', "cat > docs/direction.md <<'EOF'\nx\nEOF",
    'git checkout main -- docs/direction.md', 'git restore docs/direction.md', 'git stash push docs/direction.md',
    'git reset HEAD docs/direction.md', 'git -C "D:\\a b" checkout docs/direction.md',
  ]) {
    const r = call(plain, 'PowerShell', { command });
    check(`direction: asks before ${JSON.stringify(command)}`, asks(r, 'docs/direction.md'), r.out || r.err);
  }
  for (const command of [
    'git status docs/direction.md', 'git diff docs/direction.md', 'git --no-pager log -p -- docs/direction.md | head -50',
    'git show HEAD:docs/direction.md', 'git blame docs/direction.md', 'git grep goal docs/direction.md',
    'git -C "D:\\a b" diff docs/direction.md', 'Get-Content docs/direction.md -Raw', 'cat docs/direction.md 2>&1',
    '(Get-Content docs/direction.md | Measure-Object -Line).Lines', 'Select-String -Pattern "a|b" docs\\direction.md',
    "rg 'a|b' docs/direction.md", 'grep goal docs/direction.md', 'head -5 docs/direction.md', 'tail docs/direction.md',
    'ls docs/direction.md', 'Get-ChildItem docs -Filter direction.md', 'Test-Path docs/direction.md',
    'git add docs/direction.md && git commit -m "docs: direction.md; a -> b"',
    "git commit -m @'\ndocs: direction\n\nThe owner's words in\ndirection.md\n'@",
    'Get-Content docs/direction.md; Set-Content other.md x', 'Set-Content docs/other.md x', 'cp a.md docs/my-direction.md',
    'npm test',
  ]) {
    const r = call(plain, 'Bash', { command });
    check(`direction: silent for ${JSON.stringify(command)}`, silent(r), r.out || r.err);
  }
  let r = call(plainDir, 'PowerShell', { command: 'Set-Content docs/direction.md x' });
  check('direction: silent for a shell command without the line', silent(r), r.out || r.err);

  // Malformed input never stops a call.
  for (const [label, input] of [['no tool_input', undefined], ['a tool_input that is not an object', 'x'], ['an empty one', {}],
    ['a file_path that is not text', { file_path: 5 }], ['a command that is not text', { command: ['docs/direction.md'] }]]) {
    r = call(plain, 'Edit', input);
    check(`direction: silent for ${label}`, silent(r), r.out || r.err);
  }
  const raw = spawnSync(process.execPath, [path.join(HOOKS, 'direction-guard.js')], { input: '{not json', env, cwd: plain, encoding: 'utf8' });
  check('direction: silent for input that is not JSON', silent({ code: raw.status, out: raw.stdout, err: raw.stderr }), raw.stdout || raw.stderr);

  // The contract line.
  const read = (value) => common.readDirectionDocument(`direction-document: ${value}\n`);
  check('direction-document: the path is read relative to the project, with forward slashes',
    read('docs/a.md') === 'docs/a.md' && read('.\\docs\\a.md # note') === 'docs/a.md' && read('.claude/a.md') === '.claude/a.md' &&
    common.readDirectionDocument('') === '', read('.\\docs\\a.md # note'));
  for (const value of ['', '/docs/a.md', 'D:\\docs\\a.md', '../a.md', 'docs/', '`docs/a.md`', '<path>']) {
    check(`direction-document: ${JSON.stringify(value)} is ignored and reported`, read(value) === '' &&
      common.invalidNumberLines(`direction-document: ${value}\n`).length === 1, read(value));
  }
  check('direction-document: none switches it off without a warning', read('none') === '' &&
    common.invalidNumberLines('direction-document: none\n').length === 0, read('none'));

  const groups = readJson(path.join(HOOKS, 'hooks.json')).hooks.PreToolUse
    .filter((g) => g.hooks.some((h) => h.args?.[0]?.endsWith('/direction-guard.js')));
  check('hooks.json runs direction-guard.js before the file and shell tools', groups.length === 1 &&
    ['Edit', 'Write', 'MultiEdit', 'NotebookEdit', 'PowerShell', 'Bash'].every((tool) => groups[0].matcher.split('|').includes(tool)),
    JSON.stringify(groups));
}

function archiveTests() {
  const project = path.join(W, 'archived-project');
  writeContract(project, '# Project contract\n');
  const transcript = path.join(W, 'archive-src', 'proj', 's.jsonl');
  writeTranscript(transcript, [entry(usage(100))]);
  const put = (file, days) => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, 'x');
    const t = (Date.now() - days * DAY) / 1000;
    fs.utimesSync(file, t, t);
    return file;
  };
  const link = (target, at, type) => {
    try { fs.symlinkSync(target, at, type); return true; } catch (e) { return false; }
  };
  const home = path.join(ROOT, 'prune-home');
  check('archive tests stay inside the temporary root', !path.relative(ROOT, home).startsWith('..') && !path.relative(ROOT, HOME).startsWith('..'), home);
  const claude = path.join(home, '.claude');
  const archive = path.join(claude, 'heliotrop-archive');
  const archiveRun = (extraEnv, cwd = project, userHome = home) => runScript(path.join(HOOKS, 'archive-transcript.js'),
    { session_id: 's', transcript_path: transcript, cwd }, [], { HOME: userHome, USERPROFILE: userHome, ...extraEnv });

  const gone = [put(path.join(archive, 'proj', '00000001-aaaa-bbbb-cccc-000000000000.jsonl'), 31), put(path.join(archive, 'proj', 'sid', 'subagents', 'agent-a.jsonl'), 32),
    put(path.join(archive, 'proj', 'sid', 'subagents', 'agent-a.meta.json'), 90)];
  const kept = [
    put(path.join(archive, 'proj', '00000002-aaaa-bbbb-cccc-000000000000.jsonl'), 28),
    put(path.join(archive, 'analysis', 'results.jsonl'), 90),
    put(path.join(archive, 'proj', '00000006-aaaa-bbbb-cccc-000000000000.jsonl'), 0.1),
    put(path.join(archive, 'proj', 'sid', 'subagents', 'agent-b.jsonl'), 28),
    put(path.join(archive, 'proj', 'sid', 'subagents', 'agent-b.meta.json'), 90),
    put(path.join(archive, 'proj', 'sid', 'subagents', 'agent-lone.meta.json'), 90),
    put(path.join(archive, 'proj', 'old.txt'), 90),
    put(path.join(claude, 'stack-archive', 'proj', 'old.jsonl'), 90),
    put(path.join(claude, 'projects', 'proj', 'old.jsonl'), 90),
    put(path.join(home, 'outside', '00000003-aaaa-bbbb-cccc-000000000000.jsonl'), 90),
    put(path.join(home, 'outside-file.jsonl'), 90),
  ];
  const linkedDir = link(path.join(home, 'outside'), path.join(archive, 'linked'), 'junction');
  const linkedFile = link(path.join(home, 'outside-file.jsonl'), path.join(archive, 'proj', 'agent-linked.jsonl'), 'file');

  let r = archiveRun();
  check('prune: the first run after an upgrade deletes nothing', silent(r) && gone.every((f) => fs.existsSync(f)),
    r.err || gone.filter((f) => !fs.existsSync(f)));
  r = archiveRun(later(25 * 60 * MINUTE), bareDir);
  check('prune: without a contract nothing is deleted', silent(r) && gone.every((f) => fs.existsSync(f)), r.err);
  r = archiveRun(later(25 * 60 * MINUTE));
  check('prune: a day later the old transcripts and their .meta.json are deleted, at any depth', silent(r) && gone.every((f) => !fs.existsSync(f)),
    r.err || gone.filter((f) => fs.existsSync(f)));
  check('prune: newer files, other files and everything outside the archive stay', kept.every((f) => fs.existsSync(f)),
    kept.filter((f) => !fs.existsSync(f)));
  check('prune: the current transcript is still copied', fs.existsSync(path.join(archive, 'proj', 's.jsonl')), archive);
  check(`prune: a linked directory is neither followed nor removed${linkedDir ? '' : ' (not tested: no link rights)'}`,
    !linkedDir || (fs.lstatSync(path.join(archive, 'linked'), { throwIfNoEntry: false }) && fs.existsSync(path.join(home, 'outside', '00000003-aaaa-bbbb-cccc-000000000000.jsonl'))), archive);
  check(`prune: a linked file stays${linkedFile ? '' : ' (not tested: no link rights)'}`,
    !linkedFile || !!fs.lstatSync(path.join(archive, 'proj', 'agent-linked.jsonl'), { throwIfNoEntry: false }), archive);

  const second = put(path.join(archive, 'proj', '00000004-aaaa-bbbb-cccc-000000000000.jsonl'), 40);
  r = archiveRun(later(23 * 60 * MINUTE));
  check('prune: at most once a day', silent(r) && fs.existsSync(second), r.err);
  r = archiveRun(later(25 * 60 * MINUTE));
  check('prune: runs again after a day', silent(r) && !fs.existsSync(second), r.err);

  const old = put(path.join(W, 'archive-src', 'proj', 'old-session.jsonl'), 45);
  r = runScript(path.join(HOOKS, 'archive-transcript.js'), { session_id: 'old-session', transcript_path: old, cwd: project }, [],
    { HOME: home, USERPROFILE: home });
  check('prune: a transcript already past the age is not copied back', silent(r) && !fs.existsSync(path.join(archive, 'proj', 'old-session.jsonl')), r.err);

  // Deleting is final: a clock or a mark that cannot be right deletes nothing.
  const scene = (name, days) => {
    const userHome = path.join(ROOT, name);
    const root = path.join(userHome, '.claude', 'heliotrop-archive');
    const f = put(path.join(root, 'proj', '00000005-aaaa-bbbb-cccc-000000000000.jsonl'), days);
    put(path.join(root, 'proj', '00000006-aaaa-bbbb-cccc-000000000000.jsonl'), 0.1);
    const mark = (offsetDays) => {
      const at = path.join(root, '.last-prune');
      put(at, -offsetDays);
    };
    return { f, mark, go: (extraEnv) => archiveRun(extraEnv, project, userHome) };
  };
  for (const ahead of [60, 400]) {
    const x = scene(`prune-ahead-${ahead}`, 2);
    x.go();
    r = x.go(later(ahead * DAY));
    check(`prune: a clock ${ahead} days ahead does not empty the archive`, silent(r) && fs.existsSync(x.f), r.err || x.f);
  }
  for (const [label, offset] of [['dated a year ahead', 365], ['60 days old', -60]]) {
    const x = scene(`prune-mark-${offset}`, 90);
    x.mark(offset);
    r = x.go();
    check(`prune: with a mark ${label} nothing is deleted`, silent(r) && fs.existsSync(x.f), r.err || x.f);
    r = x.go(later(25 * 60 * MINUTE));
    check(`prune: after a mark ${label}, pruning resumes the next day`, silent(r) && !fs.existsSync(x.f), r.err || x.f);
  }

  // A clock that stays ahead, with a transcript of another session dated by it: each run takes the oldest two days only.
  const userHomeOf = (name) => path.join(ROOT, name);
  const rootOf = (name) => path.join(userHomeOf(name), '.claude', 'heliotrop-archive');
  const uuid = (n) => `${String(n).padStart(8, '0')}-aaaa-bbbb-cccc-000000000000.jsonl`;
  const AHEAD = 60;
  const dueUnder = (name) => put(path.join(rootOf(name), '.last-prune'), -(AHEAD - 25 / 24)); // a day old by that clock
  const ages = [12, 11, 9, 8, 6, 5, 3];
  const files = ages.map((days) => put(path.join(rootOf('prune-steady'), 'proj', uuid(days)), days));
  const dated = put(path.join(rootOf('prune-steady'), 'proj', uuid(99)), -AHEAD);
  for (const [run_, left] of [[1, 5], [2, 3], [3, 1]]) {
    dueUnder('prune-steady');
    r = archiveRun(later(AHEAD * DAY), project, userHomeOf('prune-steady'));
    const remaining = ages.filter((days, i) => fs.existsSync(files[i]));
    check(`prune: clock still ahead, run ${run_} takes only the oldest two days`,
      silent(r) && remaining.join() === ages.slice(-left).join() && fs.existsSync(dated), r.err || remaining.join());
  }
  const real = put(path.join(rootOf('prune-current'), 'proj', uuid(1)), 5);
  const src = path.join(W, 'archive-ahead', 'proj', uuid(7)); // a name pruning would take, were it not the live one
  writeTranscript(src, [entry(usage(100))]);
  const future = (Date.now() + AHEAD * DAY) / 1000;
  fs.utimesSync(src, future, future);
  dueUnder('prune-current');
  r = runScript(path.join(HOOKS, 'archive-transcript.js'), { session_id: path.basename(src, '.jsonl'), transcript_path: src, cwd: project }, [],
    { HOME: userHomeOf('prune-current'), USERPROFILE: userHomeOf('prune-current'), ...later(AHEAD * DAY) });
  check('prune: a clock ahead with only the current transcript dated by it deletes nothing',
    silent(r) && fs.existsSync(real), r.err || real);

  // The same with a session id that is not the transcript's file name.
  const unlike = put(path.join(rootOf('prune-unlike'), 'proj', uuid(1)), 5);
  dueUnder('prune-unlike');
  r = runScript(path.join(HOOKS, 'archive-transcript.js'), { session_id: 'another-id', transcript_path: src, cwd: project }, [],
    { HOME: userHomeOf('prune-unlike'), USERPROFILE: userHomeOf('prune-unlike'), ...later(AHEAD * DAY) });
  check('prune: the live transcript is left out also when the session id differs from its file name',
    silent(r) && fs.existsSync(unlike), r.err || unlike);

  // Another session copies a transcript anew between the listing and the deletion: a preload does so right after the
  // first look at the file.
  const refresh = path.join(ROOT, 'refresh.js');
  fs.writeFileSync(refresh, "const fs = require('fs'); const lstat = fs.lstatSync; let done = false;\n"
    + 'fs.lstatSync = (file, ...rest) => { const s = lstat(file, ...rest);\n'
    + '  if (!done && file === process.env.REFRESH_FILE) { done = true; const t = new Date(); fs.utimesSync(file, t, t); }\n'
    + '  return s; };\n');
  const renewed = put(path.join(rootOf('prune-renewed'), 'proj', uuid(1)), 31);
  put(path.join(rootOf('prune-renewed'), 'proj', uuid(2)), 0.1);
  put(path.join(rootOf('prune-renewed'), '.last-prune'), 2);
  r = archiveRun({ NODE_OPTIONS: `--require "${refresh.split(path.sep).join('/')}"`, REFRESH_FILE: renewed }, project,
    userHomeOf('prune-renewed'));
  check('prune: a transcript copied anew since the listing stays',
    silent(r) && fs.existsSync(renewed) && Date.now() - fs.statSync(renewed).mtimeMs < DAY, r.err || renewed);

  // Without a recent transcript of another session nothing is old.
  for (const [label, name, parts] of [
    ['only the current session', 'prune-alone', [['s', 'subagents', 'agent-x.jsonl'], ['s', 'subagents', 'agent-y.jsonl']]],
    ['one other old session', 'prune-single', [[uuid(2)]]],
  ]) {
    const old = parts.map((p, i) => put(path.join(rootOf(name), 'proj', ...p), 90 - i * 40));
    put(path.join(rootOf(name), '.last-prune'), 2);
    r = archiveRun({}, project, userHomeOf(name));
    check(`prune: ${label} deletes nothing`, silent(r) && old.every((f) => fs.existsSync(f)), r.err || old);
  }

  // A home directory that is empty or relative: nothing is written or deleted, and the hook does not fail.
  const oddCwd = path.join(ROOT, 'odd-home-cwd');
  fs.mkdirSync(oddCwd);
  for (const [label, value] of [['a relative', 'rel-home'], ['an empty', '']]) {
    r = runScript(path.join(HOOKS, 'archive-transcript.js'), { session_id: 's', transcript_path: transcript, cwd: project }, [],
      { HOME: value, USERPROFILE: value }, oddCwd);
    check(`archive: ${label} home directory is silent and writes nothing`, silent(r) && fs.readdirSync(oddCwd).length === 0,
      `code=${r.code} ${r.err.slice(0, 120)} ${fs.readdirSync(oddCwd)}`);
  }

  const fileHome = path.join(ROOT, 'prune-home-file');
  put(path.join(fileHome, '.claude', 'heliotrop-archive'), 90);
  r = archiveRun({}, project, fileHome);
  check('prune: an archive path that is a file stays silent and is kept', silent(r) && fs.existsSync(path.join(fileHome, '.claude', 'heliotrop-archive')), r.out + r.err);
}

let crashed = null;
try { tests(); } catch (e) { crashed = e; }
try { fs.rmSync(ROOT, { recursive: true, force: true }); } catch (e) { /* leave it */ }

console.log(results.map((x) => x.line).join('\n'));
const failed = results.filter((x) => !x.ok).length;
if (crashed) console.log(`ERROR ${crashed.stack || crashed}`);
console.log(`${results.length - failed}/${results.length} passed`);
process.exit(failed || crashed ? 1 : 0);
