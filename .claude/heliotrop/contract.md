# Project contract

## Project
<!-- Map of the project, pointers only: where the project's own documents (conventions, rules, glossary, what never to touch), the code and its entry points are. -->
Layout, conventions and always/never rules: root `CLAUDE.md`. Shared engine source: `plugins/heliotrop/`.
Codex adapter: `adapters/codex/`. Hook tests: `tests/hooks/`. Packaging: `scripts/stage.js` and `build.ps1`.

## Language
<!-- Conversation language; where the project states the language of its documents, code and commits, if it does. -->
Root `CLAUDE.md` `## Language` (conversation, documents, code and commits).

## Workflow
<!-- How review, tests, verification and commits run here. Optional: how a session starts or ends, here or in a document named here: a whole sequence replaces the engine's default steps, single extra steps are added to them. -->
Change cycle:

1. Observation from a real session (a cost, a failure, a rule that misfired).
2. A design note in `docs/design/` only when a change cannot be briefed without one.
3. Change, by subagents with disjoint files.
4. A `reviewer` slice for every change to the orchestrator rules, agents, skills or hooks, whatever its size.
5. Version bump in `plugins/heliotrop/.claude-plugin/plugin.json` and a `CHANGELOG.md` entry.
6. Observation in later real sessions.

## Checks
<!-- Check commands; optional line "on-edit: <command> {file}" at the start of a line runs after supported file edits only when the owner has locally trusted the exact command for this project. The contract does not grant trust. -->
Run `node tests/hooks/test.js` when hooks change. It covers both hosts and runs syntax checks for their hooks.
Run `./build.ps1` when packaging changes. It verifies both archives and stages the Codex plugin in `build/codex/`.

## Documents
<!-- The documents the engine works through (state of work, decisions, handover notes, others): path or outside location, purpose, template, add, remove, limit and optionally change (what may be edited, what is frozen); a declared template is binding; "read-only" where the engine only reads. A declined proposal: the document and the date. -->
- Roadmap (status): `docs/roadmap.md`; purpose: present state, queue, ideas, known problems; template: its own form;
  add: only work someone will really take on, no checklists of routine checks; remove: a done item, or one nobody has
  taken up; limit: 50 lines.
- Decision register: `docs/decisions.md`; purpose: lasting decisions, newest first; template: its own form; add: when a
  decision is taken; change: an entry is not rewritten, only marked superseded; remove: never; limit: none.
- Handover note: `docs/sessions/handover.md` (absent means nothing carries over); rules and template: the engine's
  defaults.
- Other files in `docs/sessions/`: history, read-only.
- Design notes: `docs/design/heliotrop-<version>.md`; purpose: design of a change that cannot be briefed without one;
  template: its siblings; add: before such a change; change: frozen after release; remove: never; limit: 200 lines.
- `CHANGELOG.md`: changes visible to users of the engine; template: its own form; add: with each version; change:
  released sections only to correct an error; remove: never; limit: none.
- `README.md`: install and usage; add: when skills, hooks or agents change; change: keep it describing the current
  version; remove: what no longer holds; limit: none.

## User decisions
<!-- Which decisions are the user's; where this is silent, the engine asks when a decision is risky or irreversible. -->
Direction, design decisions, releases and version bumps, commits, push.

## Overrides
<!-- Only values that differ from the defaults, each at the start of a line: "context-budget: <tokens>" (subagent backstop) or per model "context-budget: opus 180k, sonnet 160k" (a bare value covers other models), "main-context: <tokens>" (in "<a> / <b>" the second counts), or "agent-model: default sonnet, reviewer opus" (the model the orchestrator passes for each engine agent; default covers the others). An invalid line is ignored with a warning. -->

## Notes
<!-- Free; anything else the engine should know. -->
- The user does not write documents.
- A local marketplace install runs in place, so a change takes effect in every project from its next session; a copied
  or synced install changes only when the plugin is installed again. Test hooks on synthetic input (`tests/hooks/`),
  never on the live session.
- Every line of `plugins/heliotrop/core/orchestrator.md` costs context in every session of every project: add a line
  only when it pays for itself.
- One rule, one place: other files refer to it by its heading.
- Engine or project: "Tomorrow you start a completely different project. Would agents make the same mistake there
  without this rule?" Yes: engine. No: project. The engine says how agents work; the project says what is true there and
  what its owner wants, so its paths, commands and documents belong to it. When the mistake is the same but reasonable
  projects would solve it differently, the engine holds a default the project may replace. In doubt: project, until there
  is evidence.
- This repository is the engine's source: editing `plugins/heliotrop/` and using the engine's name in its files is the
  normal work here.
- Versioning: patch for a fix that changes no rule; minor for every change to rules, skills, agents, hooks or the
  contract interface that contracts written for an earlier version of the same major keep working with (a new key or
  heading has a default; a renamed key stays readable under its old name); major only for a redesign of the engine,
  decided by the user.
