# Heliotrop 5.0.0 work in progress

5.0.0 released 2026-12-18 (CHANGELOG date and committed ZIPs); what remains are the desktop checks below; read this note, orchestrator.md, heliotrop-5.0-brief.md and
`.claude/heliotrop/contract.md`. Owner installs and trusts manually. Use lighter agents with low/medium effort.

Done: shared engine in the Claude plugin tree with a Codex adapter, dual build, synthetic tests, docs, reviews.
Codex roles run as custom agents `heliotrop-<role>-light|standard|strong` with tier model and effort (luna/low,
sol/medium, astra/high); contract model names translate to tiers. Synced to `~/.codex/agents/` at Codex session start. The engine area stays `.claude/heliotrop/` (owner
decision 2026-12-18); projects keep only `CLAUDE.md`, and `~/.codex/config.toml` has
`project_doc_fallback_filenames = ["CLAUDE.md"]`. Projects are on `.claude/heliotrop/` again and their `AGENTS.md`
copies are deleted.

Open, needs the desktop apps (owner tests ChatGPT for about a month):
- Codex install, hook trust, refresh and uninstall; Codex sees the project rules from `CLAUDE.md`; `/model` shows the
  three tier models; a spawned `heliotrop-<role>-<tier>` runs on its model; an unknown `agent_type` errors or falls back;
  agents synced at session start appear in the same session or only the next; whether Codex honours
  `additionalContextLimit` (8000) and its unit.
- Codex picks the `-strong` variant where the contract says opus (e.g. KamReimagined), and a `gpt-6.3-astra` subagent
  gets the `opus` budget.
- Claude → Codex → Claude resume in a disposable project.
- After installing 5.0: `/heliotrop:helio-init` review in each project, starting with KamReimagined.
- Small gap: helio-init has no Codex-specific researcher instruction before a contract exists.
