# Heliotrop

A Claude Code plugin for working on a project with a capable partner instead of a procedure. You talk to one session; it
does the small things itself and gives larger reading and coding to subagents. Each project keeps one document with its
goal, state, queue and agreements in force.

## Install

```powershell
claude plugin marketplace add "<absolute path to this repository>"
claude plugin install heliotrop@heliotrop --scope user
```

The plugin runs in place from this repository, so edits take effect in the next session or after `/reload-plugins`.

## Skills

Only you start them; the model does not.

| Skill | Use |
|---|---|
| `/helio` | Run the project: talk, decide, delegate the larger work. |
| `/helio-solo` | One task, hands-on and close to the code. |

A project needs no setup beyond a `CLAUDE.md` that says where its document is.

## Agents

| Agent | Model | Role |
|---|---|---|
| `heliotrop:researcher` | sonnet | Reads and searches, changes nothing. |
| `heliotrop:implementer` | sonnet | Makes a described change and checks it. |
| `heliotrop:reviewer` | opus | Judges a design or a change, including whether to build it at all. |

## Moving a project from 5.x

1. Put what still matters from `.claude/heliotrop/` (the contract, saved state, handover notes) in the project's
   `CLAUDE.md` or its one document, and make `CLAUDE.md` point to that document.
2. Delete `.claude/heliotrop/`.

Version 5.x also left files outside projects that nothing uses or cleans up any more: transcripts in
`~/.claude/heliotrop-archive/`, approvals in `~/.claude/heliotrop/` and, if you used Codex, the installed plugin and
`heliotrop-*.toml` in `~/.codex/agents/`. Delete them when you no longer need them.

## Build

`build.bat` packs the committed plugin into `build/heliotrop-Claude-<version>.zip`.
