# Project contract

## Project
<!-- Map of the project, pointers only: where the project's own documents (conventions, rules, glossary, what never to touch), the code and its entry points are. -->
Layout, conventions and always/never rules: root `CLAUDE.md`. Shared engine source: `plugins/heliotrop/`.
Codex adapter: `adapters/codex/`. Hook tests: `tests/hooks/`. Packaging: `scripts/stage.js` and `build.ps1`.

## Language
<!-- Conversation language; where the project states the language of its documents, code and commits, if it does. -->
Root `CLAUDE.md` `## Language` (conversation, documents, code and commits).

## Workflow
<!-- How review, tests, verification and commits run here. -->
Change cycle:

1. Observation from a real session (a cost, a failure, a rule that misfired).
2. A design note in `docs/design/` only when a change cannot be briefed without one.
3. Change, by subagents with disjoint files.
4. A `reviewer` slice for every change to the orchestrator rules, agents, skills or hooks, whatever its size.
5. Version bump in `plugins/heliotrop/.claude-plugin/plugin.json` and a `CHANGELOG.md` entry.
6. Observation in later real sessions.

## Checks
<!-- Check commands; optional line "on-edit: <command> {file}" runs after each file edit, written at the start of a line. -->
Run `node tests/hooks/test.js` when hooks change. It covers both hosts and runs syntax checks for their hooks.
Run `./build.ps1` when packaging changes. It verifies both archives and stages the Codex plugin in `build/codex/`.

## Documents
<!-- The documents the engine works through (state of work, decisions, handover notes, others): path or outside location, purpose, format; "read-only" where the engine only reads. A declined proposal: the document and the date. -->
- Roadmap (status): `docs/roadmap.md`
- Decision register: `docs/decisions.md`
- Handover notes: `docs/sessions/`
- Design notes: `docs/design/heliotrop-<version>.md`
- `CHANGELOG.md`: changes per version.
- `README.md`: install and usage; update it when skills, hooks or agents change.

## User decisions
<!-- Which decisions are the user's; where this is silent, the engine asks when a decision is risky or irreversible. -->
Direction, design decisions, releases and version bumps, commits, push.

## Overrides
<!-- Only values that differ from the defaults, each at the start of a line: "context-budget: <tokens>" or per model "context-budget: opus 150k, sonnet 100k" (a bare value covers other models), "main-context: <notice> / <hard>", or "agent-model: researcher sonnet, verifier sonnet, default opus" (the model of an engine agent called without one; default covers the others). An invalid line is ignored with a warning. -->

## Notes
<!-- Free; anything else the engine should know. -->
- The user does not write documents.
- The engine runs in place: a change takes effect in every project from its next session. Test hooks on synthetic
  input (`tests/hooks/`), never on the live session.
- Every line of `plugins/heliotrop/core/orchestrator.md` costs context in every session of every project: add a line
  only when it pays for itself.
- One rule, one place: other files refer to it by its heading.
- Nothing project-specific in the engine; a project's paths, commands and documents belong in that project's own files
  and its contract.
- This repository is the engine's source: editing `plugins/heliotrop/` and using the engine's name in its files is the
  normal work here.
- Versioning: patch for a fix that changes no rule; minor for every change to rules, skills, agents, hooks or the
  contract interface that contracts written for an earlier version of the same major keep working with (a new key or
  heading has a default; a renamed key stays readable under its old name); major only for a redesign of the engine,
  decided by the user.
