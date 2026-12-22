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
  // After a compaction the main context is small again: let the main-context notice fire again.
  if (input.source !== 'compact') return;
  const id = input.session_id || (input.transcript_path ? path.basename(input.transcript_path, '.jsonl') : '');
  if (!id || /[\\/]/.test(id)) return;
  const sf = path.join(c.STATE_DIR, `main-${id}.json`);
  if (!fs.existsSync(sf)) return;
  try { fs.writeFileSync(sf, JSON.stringify({ level: -1 })); } catch (e) { /* */ }
}

// What the contract's `agent-model:` means for the calls of this session, both '' when it sets nothing:
// - models: the model of every engine agent, as one line. An agent without a usable override runs on the default of its
//   own file.
// - ignored: a warning naming the values the Agent tool does not take.
function agentModels(contract, pluginRoot) {
  const ignored = new Set();
  let usable = false;
  const models = c.ENGINE_AGENTS.map((agent) => {
    let model = c.readCallModel(contract, agent);
    if (model) usable = true;
    else {
      const override = c.readAgentModel(contract, agent);
      if (override) ignored.add(override);
      try {
        model = (/^model: *(\S+)/m.exec(fs.readFileSync(path.join(pluginRoot, 'agents', `${agent}.md`), 'utf8')) || [])[1];
      } catch (e) { /* left out of the line */ }
    }
    return model ? `${agent} ${model}` : '';
  });
  return {
    models: usable ? `Agent models here (contract \`agent-model:\`), pass \`model\` in every engine agent call: ${models.filter(Boolean).join(', ')}.` : '',
    ignored: ignored.size ? `Contract \`agent-model:\` value ignored, the agent's own default applies: ${[...ignored].join(', ')} ` +
      `(the Agent tool takes ${c.CALL_MODELS.join(', ')}).` : '',
  };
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
  const cwd = c.startDir(input);
  const message = c.startup(cwd, pluginRoot, '/heliotrop:helio-init');
  if (!message) return;
  const projectDir = c.findProjectDir(cwd);
  if (!projectDir) return emit(message.context, message.user);
  const { models, ignored } = agentModels(c.readContract(projectDir), pluginRoot);
  const extra = [ignored, models].filter(Boolean).map((line) => `\n${line}\n`).join('');
  emit(message.context + extra, [message.user, ignored].filter(Boolean).join('\n'));
}

main();
