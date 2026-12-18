'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const MARKER = /^# heliotrop-managed: /;
const OURS = /^heliotrop-[\w-]+\.toml$/;

// Installs the packaged role agents into <home>/agents. Touches only heliotrop-*.toml files that
// carry the Heliotrop marker: writes when missing or different, removes a stale one. An unmarked
// file of a packaged name is the user's own and is left alone (reported in `unmanaged`).
function sync(pluginRoot, home) {
  if (!path.isAbsolute(home)) throw new Error('relative Codex home');
  const source = path.join(pluginRoot, 'agents');
  const target = path.join(home, 'agents');
  const packaged = fs.readdirSync(source).filter(name => OURS.test(name)).sort();
  fs.mkdirSync(target, { recursive: true });
  let changed = 0;
  const unmanaged = [];
  for (const name of packaged) {
    const content = fs.readFileSync(path.join(source, name));
    const file = path.join(target, name);
    let current;
    try { current = fs.readFileSync(file); } catch (e) { if (e.code !== 'ENOENT') throw e; }
    if (current && current.equals(content)) continue;
    if (current && !MARKER.test(current.toString('utf8'))) {
      unmanaged.push(name);
      continue;
    }
    const tmp = file + '.' + crypto.randomUUID() + '.tmp';
    try {
      fs.writeFileSync(tmp, content);
      fs.renameSync(tmp, file);
    } catch (e) {
      try { fs.unlinkSync(tmp); } catch { /* not created */ }
      throw e;
    }
    changed++;
  }
  for (const name of fs.readdirSync(target)) {
    if (!OURS.test(name) || packaged.includes(name)) continue;
    const file = path.join(target, name);
    if (!fs.lstatSync(file).isFile()) continue;
    if (MARKER.test(fs.readFileSync(file, 'utf8'))) {
      fs.unlinkSync(file);
      changed++;
    }
  }
  return { changed, unmanaged };
}

// The tier table written by the build (`agent-tiers.json`): { tiers: { <alias>: { tier, model, effort } }, roles }.
// null when absent or unreadable.
function tiers(pluginRoot) {
  try {
    const data = JSON.parse(fs.readFileSync(path.join(pluginRoot, 'agent-tiers.json'), 'utf8'));
    return data && typeof data.tiers === 'object' && data.tiers && typeof data.roles === 'object' ? data : null;
  } catch {
    return null;
  }
}

// The Claude alias (haiku, sonnet, opus) a model name or id contains: contract names and Codex ids alike.
function aliasOf(table, name) {
  const id = String(name || '').toLowerCase();
  if (!table || !id) return '';
  return Object.keys(table.tiers).find(alias => id.includes(alias) || id.includes(table.tiers[alias].model.toLowerCase())) || '';
}

module.exports = { sync, tiers, aliasOf };
