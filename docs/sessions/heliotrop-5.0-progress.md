# Heliotrop 5.1.0 desktop verification

Resume phrase `continue desktop checks`.

A fresh native Codex agent found the queue, the handover and the tier mappings in a dry run. The owner installs
the plugin and approves its hooks manually. Read [the desktop setup](../../README.md#codex-in-the-chatgpt-desktop-app-on-windows)
and [the remaining queue](../roadmap.md#heliotrop-5051) before running the live checks.

- Install, refresh and uninstall in ChatGPT on Windows. In a disposable project, verify that Codex reads
  `CLAUDE.md` through `project_doc_fallback_filenames = ["CLAUDE.md"]` in `~/.codex/config.toml`, and that both
  hosts use the contract and state in `.claude/heliotrop/`. An `AGENTS.md` in a project takes precedence over that
  fallback. After installation, run `/heliotrop:helio-init` in review mode for each project, starting with KamReimagined.
- Run `helio-start` with and without `SessionStart`. When the hook runs, check when newly synced custom agents
  become selectable and whether the host honors `additionalContextLimit` at 8000, including its unit.
  Without the event, confirm startup through the read-only reader and expect no main-context reminders.
- In the desktop app, check model availability with `/model` and the model and effort of spawned roles.
  Try an available `agent_type`, an unknown type, and explicit delegation when the field is absent. Check the
  contract's Opus choice maps to strong Sol 6.2 with high effort, distinct from standard Sol 6.2 with medium
  effort, and that attributable measurements apply the corresponding alias budget. Check light Luna with low effort.
- In a disposable project, resume Claude Code → Codex → Claude Code. Verify two parallel agents, report
  identification and correction, context notices when attributable, and archiving when transcript paths arrive.
  Check the Codex `helio-init` researcher brief before a contract exists.
