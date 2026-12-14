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

// Writes `text` to `rel` under `dir`: the 4.x contract path unless another one is given.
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
writeContract(editDir, '# Project contract\non-edit: echo {file}; exit 1\n');

const env = Object.assign({}, process.env, { TEMP: TMP, TMP, TMPDIR: TMP, HOME, USERPROFILE: HOME });
delete env.CLAUDE_PROJECT_DIR;
delete env.CLAUDE_PLUGIN_ROOT;

function run(hook, input, extraEnv) {
  const r = spawnSync(process.execPath, [path.join(HOOKS, hook)], {
    input: JSON.stringify(input), env: Object.assign({}, env, extraEnv || {}), encoding: 'utf8',
  });
  return { code: r.status, out: r.stdout, err: r.stderr };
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

function tests() {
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

  // Finding the project: nearest directory upwards with .claude/heliotrop/contract.md (or the 3.x .claude/contract.md).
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
  r = run('post-edit.js', { cwd: editDir, tool_name: 'Write', tool_input: { file_path: edited } });
  check('post-edit failing check: exit 2 and the notice prefix', r.code === 2 && r.err.startsWith(`On-edit check failed for ${edited}:`) && !/Heliotrop/.test(r.err),
    `code=${r.code} err='${r.err.slice(0, 80)}'`);
  fs.mkdirSync(path.join(editDir, 'sub'), { recursive: true });
  r = run('post-edit.js', { cwd: path.join(editDir, 'sub'), tool_name: 'Write', tool_input: { file_path: edited } });
  check('contract found from a subdirectory cwd (post-edit)', r.code === 2 && /^On-edit check failed for /.test(r.err), `code=${r.code}`);
  r = run('post-edit.js', { cwd: plainDir, tool_name: 'Write', tool_input: { file_path: edited } });
  check('post-edit without an on-edit line: silent', silent(r), `code=${r.code} err='${r.err}'`);
  // The path reaches the command as data: `$(...)`, `$HOME` and quotes are neither run nor expanded.
  const literalDir = path.join(W, 'literal');
  const received = path.join(literalDir, 'received.txt');
  writeContract(literalDir, `# Project contract\non-edit: ${process.platform === 'win32'
    ? 'Set-Content -LiteralPath received.txt -NoNewline -Value {file}'
    : "printf '%s' {file} > received.txt"}\n`);
  const tricky = path.join(literalDir, 'a $(echo pwned) $HOME it\'s "q" `b.txt');
  r = run('post-edit.js', { cwd: literalDir, tool_name: 'Write', tool_input: { file_path: tricky } });
  const got = fs.existsSync(received) ? fs.readFileSync(received, 'utf8') : null;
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

  // Both contracts present: the 4.x one wins, no migration notice.
  const bothDir = path.join(W, 'both');
  writeContract(bothDir, CONTRACT_TEXT);
  writeContract(bothDir, '# Old contract\ncontext-budget: 10k\n', common.CONTRACT_3X);
  r = run('session-start.js', { session_id: 'x', source: 'startup', cwd: bothDir }, { CLAUDE_PLUGIN_ROOT: fakeRoot });
  j = parse(r.out); c = ctx(j);
  check('both contracts: the 4.x one wins, no migration notice',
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
  const hasPlaceholders = /\{\{(context-budget|main-notice|main-hard|main-remind|contract-path|working-path)\}\}/.test(realRules);
  const realExpected = realRules.split('{{context-budget}}').join(K(DEFAULT_BUDGET)).split('{{main-notice}}').join(K(DEFAULT_MAIN_NOTICE))
    .split('{{main-hard}}').join(K(DEFAULT_MAIN_HARD)).split('{{main-remind}}').join(K(MAIN_REMIND_STEP))
    .split('{{contract-path}}').join(path.join(plainDir, common.CONTRACT)).split('{{working-path}}').join(path.join(realCore, 'working.md'));
  check('real orchestrator.md: rules with the defaults and paths substituted, no contract text, no placeholder left',
    r.code === 0 && c === `${realExpected}\n` && !c.includes('{{'),
    `placeholders in orchestrator.md: ${hasPlaceholders ? 'yes' : 'not yet'}; len=${c.length}`);
  // The injection with the real rules and a typical contract (this repository's own) stays within 8000 characters:
  // Claude Code keeps about 10k characters of hook context and replaces the rest with a preview.
  const typicalDir = path.join(W, 'typical');
  writeContract(typicalDir, fs.readFileSync(path.join(REPO, common.CONTRACT), 'utf8'));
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
  for (const f of fs.readdirSync(HOOKS).filter((n) => n.endsWith('.js'))) {
    const s = spawnSync(process.execPath, ['--check', path.join(HOOKS, f)], { encoding: 'utf8' });
    check(`node --check ${f}`, s.status === 0, (s.stderr || '').trim().split('\n')[0] || 'ok');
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
