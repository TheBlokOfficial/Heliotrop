// Claude SessionStart: reset notices on compaction, then inject shared rules and paths.
'use strict';
const fs = require('fs');
const path = require('path');
const c = require('./common');

function cleanState(input) {
  let names = [];
  try { names = fs.readdirSync(c.STATE_DIR); } catch (e) { return; }
  const cutoff = Date.now() - c.STATE_MAX_AGE_MS;
  for (const name of names) {
    const f = path.join(c.STATE_DIR, name);
    try { if (fs.statSync(f).isFile() && fs.statSync(f).mtimeMs < cutoff) fs.unlinkSync(f); } catch (e) { /* skip */ }
  }
  // After a compaction the main context is small again: let every main-context level fire again.
  if (input.source !== 'compact') return;
  const id = input.session_id || (input.transcript_path ? path.basename(input.transcript_path, '.jsonl') : '');
  if (!id || /[\\/]/.test(id)) return;
  const sf = path.join(c.STATE_DIR, `main-${id}.json`);
  if (!fs.existsSync(sf)) return;
  try { fs.writeFileSync(sf, JSON.stringify({ level: -1 })); } catch (e) { /* */ }
}

function emit(context, user) {
  const out = { hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: context } };
  if (user) out.systemMessage = user;
  process.stdout.write(JSON.stringify(out));
}

function main() {
  const input = c.readInput();
  try { cleanState(input); } catch (e) { /* the notices still work */ }

  const pluginRoot = process.env.CLAUDE_PLUGIN_ROOT || path.resolve(__dirname, '..');
  const message = c.startup(c.startDir(input), pluginRoot, '/heliotrop:helio-init');
  if (message) emit(message.context, message.user);
}

main();
