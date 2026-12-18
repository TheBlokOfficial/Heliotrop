## Project
A Claude Code and Codex plugin: a project-agnostic orchestrator workflow. Layout:

- `plugins/heliotrop/`: the engine (orchestrator rules, skills, agents, hooks, templates).
- `tests/hooks/`: hook smoke test on synthetic input.
- `docs/` (roadmap, decision register, design notes, session notes), `README.md`, `CHANGELOG.md`: documents.

## Language
Conversation: Polish. The roadmap: Polish. Other documents: English. Code and commits: English.

## Conventions
- Commits: Conventional Commits, `<type>(heliotrop): <summary> (<version>)` when the version changes.
- Branch: `main`.

## Always / never
- When a change includes a move or rename, do it last, after the edits inside the moved files.
- After a change, check that no old name or stale reference remains in the files it touched.
