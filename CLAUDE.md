## Project
Heliotrop, a Claude Code plugin: a project-agnostic orchestrator workflow. The plugin is in `plugins/heliotrop/`.
Goal, state, queue and the agreements in force, including the test every rule must pass: `docs/roadmap.md`.

The owner's install runs in place from the main checkout, so a change there takes effect in every project from its next
session.

## Language
Conversation and the roadmap: Polish. Other documents, code and commits: English.

## Conventions
- Commits: Conventional Commits, `<type>(heliotrop): <summary> (<version>)` when the version changes.
- Branch: `main`. The user decides on releases, commits and pushes.
- A new version is set in `plugins/heliotrop/.claude-plugin/plugin.json` and gets a `CHANGELOG.md` entry.
