# Heliotrop

A Claude Code plugin for working on a project with a capable partner instead of a procedure. You talk to one session, and
subagents do the reading and coding. Each project has one document for you to follow, with its goal, state, queue and
agreements in force. Beside it is `handover.md`, a note from one session to the next, usually empty.

## Install

```powershell
claude plugin marketplace add "<absolute path to this repository>"
claude plugin install heliotrop@heliotrop --scope user
```

Installed this way, the plugin runs in place from this repository, so edits take effect in the next session or after
`/reload-plugins`. In the desktop app you can upload the archive from `build/` instead; that is a copy, so every new
version has to be uploaded again.

## Skills

Only you start them; the model does not. Type your first message after the name.

| Skill | Use |
|---|---|
| `/orchestrator` | Run the project: talk and decide, while subagents do the work. |
| `/developer` | One task, close to the code; only the heavy parts go to subagents. |

A project needs no setup beyond a `CLAUDE.md` that says where your document is.

## Agents

| Agent | Model | Role |
|---|---|---|
| `heliotrop:researcher` | sonnet | Reads and searches, changes nothing. |
| `heliotrop:implementer` | sonnet | Makes a described change and checks it. |
| `heliotrop:reviewer` | opus | Judges a design or a change, including whether to build it at all. |

## Moving a project from 5.x

1. Put what still matters from `.claude/heliotrop/` (the contract, saved state) in the project's `CLAUDE.md` or in your
   document, and make `CLAUDE.md` point to that document. A handover note still in use becomes `handover.md` beside it.
2. Delete `.claude/heliotrop/`.

Version 5.x also left files outside projects that nothing uses or cleans up any more: transcripts in
`~/.claude/heliotrop-archive/`, approvals in `~/.claude/heliotrop/` and, if you used Codex, the installed plugin and
`heliotrop-*.toml` in `~/.codex/agents/`. Delete them when you no longer need them.

## Build

`build.bat` packs the committed plugin into `build/heliotrop-Claude-<version>.zip`.
