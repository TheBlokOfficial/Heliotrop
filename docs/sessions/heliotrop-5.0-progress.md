# Heliotrop 5.0.0 work in progress

Implementation is committed on main; read this note, orchestrator.md, heliotrop-5.0-brief.md and
`.heliotrop/contract.md`. Owner installs and trusts manually. Use lighter agents with low/medium effort.

Done: shared hooks, Codex adapter, dual build, core and skills, synthetic tests (181/181), docs, independent review.
Codex roles run as custom agents `heliotrop-<role>` with per-role model and effort (luna/low, sol/medium,
astra/high), synced to `~/.codex/agents/` at Codex session start. Both 5.0.0 ZIPs built and committed.
Other projects: the `.heliotrop/` migration is committed and pushed in KamReimagined, AlbionHarvester, AsystentDM
and Chronicle.

Open, needs the desktop apps:
- Codex install, hook trust, refresh and uninstall; `/model` shows the three role models; a spawned
  `heliotrop-<role>` runs on its model; an unknown `agent_type` errors or falls back; agents synced at session start
  appear in the same session or only the next; whether Codex honours `additionalContextLimit` (8000) and its unit.
- Claude → Codex → Claude resume in a disposable project.
- After installing 5.0: `/heliotrop:helio-init` review in each project, starting with KamReimagined.
- Owner removes the `AGENTS.md` copies of `CLAUDE.md` (Heliotrop, KamReimagined, AsystentDM, Chronicle).
- Small gap: helio-init has no Codex-specific researcher instruction before a contract exists.
- Release decision (tag, publishing).
