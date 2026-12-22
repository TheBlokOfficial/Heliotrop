// Called by build.ps1. Read each source once so both hosts see the same working tree.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');

const { agentToml } = require('./codex-agents');

const root = path.resolve(__dirname, '..');
const stage = process.argv[2];
const plugin = 'plugins/heliotrop';
const marketplace = '.agents/plugins/marketplace.json';
const skills = ['helio-start', 'helio-end', 'helio-init', 'helio-protocol', 'helio-write-doc'];
const roles = ['doc-writer', 'implementer', 'researcher', 'reviewer', 'test-writer', 'verifier'];
const templates = ['adr', 'changelog', 'decisions', 'handover-note', 'spec', 'state'];
const placeholders = ['contract-path', 'working-path', 'state-dir', 'main-hard', 'context-budget'];

function sources(dir) {
  const files = new Map();
  const names = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', dir],
    { cwd: root, encoding: 'utf8' });
  for (const name of names.split('\0').filter(Boolean)) {
    const file = path.join(root, name);
    if (!fs.existsSync(file)) continue; // Deleted locally but still in the index.
    assert(fs.lstatSync(file).isFile() && fs.realpathSync(file).startsWith(fs.realpathSync(path.join(root, dir)) + path.sep),
      'Not a plugin file: ' + name);
    files.set(name.slice(dir.length + 1), fs.readFileSync(file));
  }
  return files;
}

function read(files, name) {
  assert(files.get(name)?.length, 'Missing resource: ' + name);
  return files.get(name).toString('utf8');
}

function write(files, dir) {
  for (const [name, content] of files) {
    const file = path.join(stage, dir, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content, { flag: 'wx' });
  }
}

function json(data) {
  return JSON.stringify(data, null, 2) + '\n';
}

// Accept the project's single-line YAML subset. Quote ambiguous descriptions at the source.
function frontmatter(file, source, expected) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]+)$/.exec(source);
  assert(match && match[2].trim(), 'Incomplete front matter or body: ' + file);
  const fields = match[1].split(/\r?\n/);
  assert.equal(fields[0], 'name: ' + expected, file);
  assert(fields[1]?.startsWith('description: '), 'Missing description: ' + file);
  let description = fields[1].slice('description: '.length).trim();
  if (description.startsWith('"')) description = JSON.parse(description);
  else assert(!/:\s| #|^[#'!&*|>{[\]@%]/.test(description), 'Quote YAML description: ' + file);
  assert(description && description.length <= 1024, 'Invalid description: ' + file);
  return { description, fields: fields.slice(2), body: match[2].trimStart() };
}

// Translate only invocation tokens. Startup renders project-specific variables.
function portable(text) {
  return text.replace(/(?<![\w./-])(?:\/?heliotrop:([\w-]+)|\/(helio-[\w-]+))/g, (_, id, short) => {
    assert(skills.includes(id || short) || roles.includes(id), 'Unknown skill or role: ' + (id || short));
    return id || short;
  });
}

function validate(files, codex) {
  for (const [name, content] of files) {
    const text = content.toString('utf8');
    if (/\.(md|json|yaml|toml)$/.test(name)) {
      const remaining = name === 'core/orchestrator.md'
        ? text.replace(/\{\{([\w-]+)\}\}/g, (token, key) => placeholders.includes(key) ? '' : token)
        : text;
      assert(!/\{\{|@@[\w-]+@@/.test(remaining), 'Unresolved placeholder: ' + name);
      if (codex && /\.(md|toml)$/.test(name)) assert(!text.includes('heliotrop:'), 'Claude reference: ' + name);
    }
    if (name.endsWith('.js')) {
      for (const [, local] of text.matchAll(/require\(['"]\.\/([\w-]+)(?:\.js)?['"]\)/g)) {
        read(files, 'hooks/' + local + '.js');
      }
    }
  }
  const hooks = JSON.parse(read(files, 'hooks/hooks.json')).hooks;
  const events = ['SessionStart', 'Stop', 'SubagentStop', 'PostToolUse',
    ...(codex ? ['PostModelRequest'] : ['PreToolUse'])];
  for (const event of events) assert(hooks[event]?.some(group => group.hooks.length), 'Missing hook: ' + event);
  if (!codex) {
    for (const tool of ['Agent', 'SubagentHandback']) {
      assert(hooks.PreToolUse.some(group => group.matcher.split('|').includes(tool)), 'Missing PreToolUse hook: ' + tool);
    }
  }
  for (const group of Object.values(hooks).flat()) {
    for (const hook of group.hooks) {
      const match = codex
        ? /^node "\$\{PLUGIN_ROOT\}\/(hooks\/[\w-]+\.js)"$/.exec(hook.command)
        : /^\$\{CLAUDE_PLUGIN_ROOT\}\/(hooks\/[\w-]+\.js)$/.exec(hook.args?.[0]);
      assert(match && hook.type === 'command' && (codex || hook.command === 'node'), 'Invalid hook: ' + json(hook));
      read(files, match[1]);
    }
  }
}

const claude = sources(plugin);
const { name, version } = JSON.parse(read(claude, '.claude-plugin/plugin.json'));
assert.equal(name, 'heliotrop');
assert(/^\d+\.\d+\.\d+$/.test(version), 'Expected a semantic version');
for (const key of placeholders) assert(read(claude, 'core/orchestrator.md').includes('{{' + key + '}}'), 'Missing runtime key: ' + key);
read(claude, 'core/working.md');
read(claude, 'skills/helio-init/contract-template.md');
for (const id of templates) read(claude, 'skills/helio-write-doc/templates/' + id + '.md');
validate(claude, false);

const codex = sources('adapters/codex');
const agentModels = JSON.parse(read(codex, 'agent-models.json'));
const tierNames = Object.values(agentModels).map(e => e.tier);
assert(tierNames.every(t => /^[a-z]+$/.test(t || '')) && new Set(tierNames).size === tierNames.length,
  'agent-models.json: each entry needs a unique tier');
for (const file of ['hooks/common.js', 'hooks/on-edit.js']) {
  assert(!codex.has(file), 'Duplicate shared hook: ' + file);
  read(claude, file);
  codex.set(file, claude.get(file));
}
for (const [file, content] of claude) {
  if (/^(skills|core)\//.test(file)) {
    codex.set(file, file.endsWith('.md') ? portable(content.toString('utf8')) : content);
  }
}
for (const id of skills) {
  const dir = 'skills/' + id;
  const file = dir + '/SKILL.md';
  const { description, fields, body } = frontmatter(file, read(codex, file), id);
  assert(fields.every(line => /^(?:user-invocable: false|argument-hint: ".+")$/.test(line)), 'Unknown skill metadata: ' + file);
  const setup = id === 'helio-start'
    ? 'Run the packaged startup reader as the first step, even if no SessionStart context arrived. Resolve ' +
      'the absolute path to `../../hooks/codex-startup.js` from this loaded skill’s directory. Run ' +
      'Node with that path as a single quoted argument, using the user’s project directory as the tool workdir. ' +
      'Use the rendered rules and delegation instructions. If setup is missing or inactive, follow the reader’s setup ' +
      'direction and stop. If the reader fails or yields no rules, report the failure before proceeding.\n\n' +
      'Before planning, read the applicable project instructions and the contract, then follow Session start in the ' +
      'rendered rules, or the project’s own start steps where the contract defines them. Report missing or ambiguous ' +
      'inputs. Identify the first task and its role before delegating.\n\n'
    : id === 'helio-init'
      ? 'For the survey, spawn a native subagent with `HELIOTROP_ROLE=researcher` on the first line. ' +
        'Even before a contract or startup context exists, include instructions to read `../../roles/researcher.md` ' +
        'and `../helio-protocol/SKILL.md`, resolving both to absolute paths from this skill’s directory.\n\n'
      : '';
  codex.set(file, '---\nname: ' + id + '\ndescription: ' + JSON.stringify(description) + '\n---\n\n' + setup + body);
  if (fields.includes('user-invocable: false')) {
    codex.set(dir + '/agents/openai.yaml', 'policy:\n  allow_implicit_invocation: false\n');
  }
}
const roleModels = {};
for (const id of roles) {
  const file = 'agents/' + id + '.md';
  const { description, fields, body } = frontmatter(file, read(claude, file), id);
  codex.set('roles/' + id + '.md', portable('# ' + id + '\n\n' + description + '\n\n' + body));
  const claudeModel = fields.map(line => /^model: (\S+)$/.exec(line)?.[1]).find(Boolean);
  roleModels[id] = claudeModel;
  for (const { tier } of Object.values(agentModels)) {
    codex.set('agents/heliotrop-' + id + '-' + tier + '.toml',
      agentToml({ id, description: portable(description), body: portable(body), claudeModel, version, tier }, agentModels));
  }
}
// The hooks read the tier table and each role's default alias at runtime.
codex.set('agent-tiers.json', json({ tiers: agentModels, roles: roleModels }));
codex.delete('agent-models.json'); // Build input only.
codex.set('plugin.json', json({
  $schema: 'https://agent-plugins.org/schemas/1.0.0/plugin.schema.json',
  name, version,
  description: 'Project-agnostic orchestrator workflow with a shared project contract, subagent roles and local hooks.',
  extensions: { 'com.openai': { hooks: './hooks/hooks.json', interface: { displayName: 'Heliotrop' } } }
}));
validate(codex, true);

const market = json({
  name,
  plugins: [{
    name, source: { source: 'local', path: './' + plugin },
    policy: { installation: 'AVAILABLE', authentication: 'ON_INSTALL' }, category: 'Productivity'
  }]
});
// Refuse to replace an unrelated directory, even with a custom output path.
const previous = path.join(path.dirname(stage), 'codex');
if (fs.existsSync(previous)) {
  assert(fs.lstatSync(previous).isDirectory() &&
    JSON.parse(fs.readFileSync(path.join(previous, marketplace), 'utf8')).name === name,
  'Not a generated Heliotrop marketplace: ' + previous);
}
write(claude, 'claude');
write(codex, 'codex/' + plugin);
write(new Map([[marketplace, market]]), 'codex');
