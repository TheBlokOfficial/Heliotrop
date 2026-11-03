# Heliotrop

A Claude Code marketplace with one plugin, `heliotrop`: a project-agnostic orchestrator workflow. The main session
(the orchestrator) works with the user: it takes decisions, writes briefs and judges results. Subagents do the reading
and execution, so the main context stays small.

The engine imposes the quality of the craft, not its kind, and the project does not know the engine exists.
Everything engine-owned lives in one committed directory, `.claude/heliotrop/`: the contract `contract.md` and, only
when needed, other engine files. Nothing outside it mentions the engine or depends on it: no CLAUDE.md block, no
engine-format documents. The project's documents (roadmap, notes, decision logs, conventions) stay in the project, in
its own locations and formats; the contract only points to them. The engine never contains a project's paths,
commands or documents.

## How it works

| Area | Behaviour | Rule |
|---|---|---|
| Roles | User: direction and decisions. Orchestrator: plans, delegates, decides, integrates. Subagents: one slice each, from a brief, with a short return. | `core/orchestrator.md` |
| Main context | A notice point (reading moves to subagents, plan the landing) and a hard point (`end` with a handover note), then reminders. | core rules |
| Subagent budget | Each subagent is told near the budget, at it and past it; at the budget it returns `Status: partial` with the remaining steps. | core rules |
| User decisions | Deleting or overwriting data, anything outward-facing, choices that bind architecture, interfaces or direction, taste, and scope changes: the orchestrator asks all open questions at once, each with a recommendation. | core rules |
| Modes | Never announced. Build: the user names a piece of work and gets a result. Conversation: the orchestrator thinks with the user about design, options or direction; an unclear opening is treated as one. A quick question is answered directly in either mode. | guidance |
| Failures | Conflicting returns are checked at the source; a failed slice is retried once, narrower, then goes to the user; fixes are capped at two rounds and no check is weakened. | guidance |
| Guidance | Context economy, delegation, briefs, slices, focus, communication, documents, session start and end: a few sentences each, with the reason. | guidance |
| Contract | `.claude/heliotrop/contract.md` with a fixed skeleton: Project (a map of pointers to documents, code and conventions), Language, Workflow, Checks, Documents, User decisions, Overrides, Notes. It holds pointers and engine-only preferences, never copies of project facts. Injected after the rules at session start; subagents learn its path from `protocol`. Precedence: the user, the contract, the engine. | `skills/init/contract-template.md` |
| Documents | Quality, not kind: documents the engine works through stay current, true, free of duplication and understandable without the conversation. No document type, set, location, template or section structure is required; the project's format wins. A missing document the work needs is proposed once; declined, the engine keeps that state in `.claude/heliotrop/state.md`. | `core/orchestrator.md` |
| Guard | A project without a contract gets nothing: no rules, notices, on-edit check or archive. Exceptions: a 3.x contract at `.claude/contract.md` keeps working, with a line asking to run `/heliotrop:init` to migrate; 2.x project notes (`.claude/project.md`) produce a single line pointing to `/heliotrop:init`. | `hooks/common.js` |

The numbers (subagent budget, main-context points, reminder step, warning share, state age) are set only in
`hooks/common.js`. The rules the session receives show the values in effect for the project, including contract
overrides.

## Layout

```
.claude-plugin/marketplace.json       marketplace "heliotrop"
plugins/heliotrop/
  .claude-plugin/plugin.json
  core/orchestrator.md                orchestrator rules, injected at session start
  agents/                             researcher, implementer, test-writer, reviewer, doc-writer, verifier
  skills/                             see Skills
  hooks/                              SessionStart, PostToolUse and Stop hooks (Node.js); common.js holds the numbers
tests/hooks/test.js                   hook smoke test on synthetic input
build.bat, build.ps1                  packs the plugin into build/
build/heliotrop-<version>.zip         packed plugin, rebuilt with every release
docs/                                 design notes, decision register, roadmap, handover notes
```

## Skills

| Skill | Use |
|---|---|
| `/heliotrop:init` | Runs on a setup intent. Surveys what exists, maps the project's documents in the contract `.claude/heliotrop/contract.md`, asks what the survey cannot show, and lists duplicates, contradictions and stale information with an offer to help. In an empty or near-empty directory it becomes a conversation (what, for whom, the first result, the stack) and helps start the project. Also reviews an existing setup and migrates 3.x, 2.x and 1.x projects. |
| `/heliotrop:end` | Close a session or hand the work to a new one: small leftovers, the state of work (where the contract maps it, else `.claude/heliotrop/state.md`) and the decision record where mapped, the contract's end steps, a short report that lists contract changes and gives the state and next step. It judges whether the work continues; if so, it also writes a handover note where the contract maps handover notes (else the `## Handover` section of `.claude/heliotrop/state.md`) and tells the user how to resume. |
| `heliotrop:write-doc` | Internal: quality rules for writing documents; optional example templates in `skills/write-doc/templates/` for a new document when the project has no form of its own. |
| `heliotrop:protocol` | Internal: subagent protocol with the contract path and a short user-decides list, preloaded into every engine agent. |

`end` without a contract points to `/heliotrop:init`.

## Hooks

| Hook | Does |
|---|---|
| SessionStart | In a project with a contract: injects the orchestrator rules (numbers filled in) and the contract; warns about a number line that is present but invalid (its default applies); notes a contract that is empty or unreadable; with a 3.x contract adds a line asking to run `/heliotrop:init`; resets the main-context notices after a compaction; deletes budget state past its age limit. Without a contract: silent, or the single legacy line for 2.x notes. |
| PostToolUse, Edit/Write | Runs the contract's `on-edit:` command for the edited file, passed in the `ON_EDIT_FILE` environment variable, never interpolated into the command; the command times out before the hook. A failure is reported back (`On-edit check failed for <file>`). |
| PostToolUse, every tool | Main-context and subagent-budget notices, prefixed `Main context:` and `Context budget:`. |
| Stop | In a project with a contract, copies the session's transcripts to `~/.claude/heliotrop-archive/`. |

## Agents

| Agent | Model | Role |
|---|---|---|
| `heliotrop:researcher` | haiku | search and heavy reading; writes a note only where the brief names a path |
| `heliotrop:implementer` | sonnet | one scoped change plus its checks; on request reproduces and diagnoses a defect without fixing it |
| `heliotrop:test-writer` | sonnet | tests for a finished slice from its specification, or a failing reproduction test of a reported bug; reports defects |
| `heliotrop:reviewer` | opus | review of diffs and designs, including security and data safety; writes a report only where the brief names a path |
| `heliotrop:doc-writer` | sonnet | documents at the path the brief names, in the project's own form and language |
| `heliotrop:verifier` | haiku | runs checks or a checklist, reports the outcome |

Subagents never commit.

## Install

Requirements: Claude Code and Node.js on `PATH`.

```
claude plugin marketplace add <path to this repository>
claude plugin install heliotrop@heliotrop --scope user
```

Reinstall from the old `stack` plugin (0.x):

```
claude plugin uninstall stack@agent-stack
claude plugin marketplace remove agent-stack
claude plugin marketplace add <path to this repository>
claude plugin install heliotrop@heliotrop --scope user
```

Upgrading a project from 3.x: it keeps working from `.claude/contract.md`, and each session start asks to run
`/heliotrop:init`. Init moves the contract to `.claude/heliotrop/contract.md` (headings kept), maps the existing
documents, searches for the engine's name outside its directory, removes the CLAUDE.md block only with your approval,
and for each 3.x-born document (roadmap, session notes) asks whether it stays as the project's own (cleaned of the
engine's name) or moves into the engine directory.

Upgrading a project from 1.x or 2.x: the engine stays inactive there until `/heliotrop:init` migrates
`.claude/project.md` into the contract. The old file is removed only after approval.

Tip: set `"promptCacheTtl": "1h"` in `~/.claude/settings.json`. The orchestrator often waits on subagents longer than
5 minutes, and a plugin cannot set the main session's cache TTL.

The marketplace is a local directory, so the plugin runs in place: edits take effect at the next session start or
after `/reload-plugins`. Onboard a project with `/heliotrop:init`.

## Uninstall

Delete `.claude/heliotrop/` from a project. Nothing outside it mentions the engine, nothing breaks, and every project
document is correct as of its last update. Claude Code's own configuration (`.claude/settings.json`: plugin enablement,
permissions) is tool configuration; remove the plugin entry there if you no longer want the plugin enabled.

## Build

`build/heliotrop-<version>.zip` holds the plugin with `.claude-plugin/plugin.json` at the zip root, for installs that
take a plugin archive instead of a marketplace. Rebuild it after a change to `plugins/heliotrop/` and commit it with the
release: run `build.bat` (or double-click it), a wrapper for `build.ps1`.

The version comes from `plugin.json`; older zips in `build/` are removed. The script packs git-tracked and untracked,
non-ignored files from the working tree, with forward-slash paths and a fixed timestamp, so unchanged content gives an
identical zip.

## Changing the engine

This repository is the engine's source; its own working rules are in
[.claude/heliotrop/contract.md](.claude/heliotrop/contract.md) and [CLAUDE.md](CLAUDE.md). Changes are listed in
[CHANGELOG.md](CHANGELOG.md), lasting decisions in [docs/decisions.md](docs/decisions.md), the state and open work in
[docs/roadmap.md](docs/roadmap.md). Design notes: [2.0](docs/design/heliotrop-2.0.md),
[4.0](docs/design/heliotrop-4.0.md); 3.0 has no design note, its decisions are in the register.
