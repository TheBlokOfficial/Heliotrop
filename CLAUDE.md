## Project
Heliotrop, a Claude Code plugin: a project-agnostic orchestrator workflow. The plugin is in `plugins/heliotrop/`.
Goal, state, queue and the agreements in force, including the test every rule must pass: `docs/roadmap.md`.

The owner's sessions in the desktop app run an uploaded copy of the plugin, not this checkout. A change takes effect only
after a build and a new upload of the archive from `build/`.

## Language
Conversation and the roadmap: Polish. Other documents, code and commits: English.

## Conventions
- Commits: Conventional Commits, `<type>(heliotrop): <summary> (<version>)` when the version changes.
- Branch: `main`. The user decides on releases, commits and pushes.

The version is set in `plugins/heliotrop/.claude-plugin/plugin.json`. Patch: better wording or a fix, behaviour
unchanged. Minor: a rule, skill or agent added, changed or removed. Major: a redesign of the engine, or a change after
which projects must be adapted; the user decides on it. Only a major version gets a `CHANGELOG.md` entry.
