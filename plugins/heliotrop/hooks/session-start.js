// SessionStart: inject the orchestrator rules only, with the numbers in effect for the project and the absolute paths
// of the project contract (.claude/heliotrop/contract.md, else the 3.x .claude/contract.md) and of core/working.md;
// the contract text itself is not injected (the session reads it by path). Notices follow: a 3.x contract asks for
// migration with /heliotrop:helio-init, an empty or unreadable contract gets one line, and each number line that is
// present but invalid gets a warning. The notices also go
// to the user (systemMessage). No contract: silent, except one line when earlier-version project notes
// (.claude/project.md) are found. Also keeps the context-budget state: after a compaction the main-context notices
// start again, and state older than STATE_MAX_AGE_MS is deleted.
'use strict';
const fs = require('fs');
const path = require('path');
const c = require('./common');

const LEGACY_LINE = 'Project notes from an earlier engine version found (.claude/project.md); the engine is inactive ' +
  'until they are migrated with /heliotrop:helio-init.';
const slash = (p) => p.split(path.sep).join('/');
const MIGRATE_LINE = `Contract at the 3.x path ${slash(c.CONTRACT_3X)}: run /heliotrop:helio-init to migrate it to ` +
  `${slash(c.CONTRACT)}.`;
const invalidLine = (line) => `Contract line ignored, invalid value (the default applies): ${line}`;
const emptyLine = (file) => `Contract ${slash(file)} is empty or unreadable: the engine runs on its defaults; run ` +
  '/heliotrop:helio-init to review it.';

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
  if (!id) return;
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

  const cwd = c.startDir(input);
  const projectDir = c.findProjectDir(cwd);
  if (!projectDir) {
    if (c.findLegacyDir(cwd)) emit(LEGACY_LINE);
    return;
  }

  const pluginRoot = process.env.CLAUDE_PLUGIN_ROOT || path.resolve(__dirname, '..');
  let rules = '';
  try { rules = fs.readFileSync(path.join(pluginRoot, 'core', 'orchestrator.md'), 'utf8'); } catch (e) { /* */ }
  const contract = c.readContract(projectDir);
  const file = c.contractFile(projectDir);
  const points = c.readMainPoints(contract);
  const values = {
    'context-budget': c.formatK(c.readBudget(contract)),
    'main-notice': c.formatK(points.notice),
    'main-hard': c.formatK(points.hard),
    'main-remind': c.formatK(c.MAIN_REMIND_STEP),
    'contract-path': path.join(projectDir, file),
    'working-path': path.join(pluginRoot, 'core', 'working.md'),
  };
  for (const key of Object.keys(values)) rules = rules.split(`{{${key}}}`).join(values[key]);

  // The file exists (the project was found by it), so no text means it is empty or could not be read.
  const notices = (file === c.CONTRACT_3X ? [MIGRATE_LINE] : []).concat(contract.trim() ? [] : [emptyLine(file)])
    .concat(c.invalidNumberLines(contract).map(invalidLine));
  const tail = notices.length ? `\n${notices.join('\n')}\n` : '';
  emit(`${rules.trimEnd()}\n${tail}`, notices.join('\n'));
}

main();
