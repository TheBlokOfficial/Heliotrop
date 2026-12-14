# Heliotrop

A Claude Code marketplace with one plugin, `heliotrop`: a project-agnostic orchestrator workflow. The main session
(the orchestrator) works with the user: it takes decisions, writes briefs and judges results. Subagents do the reading
and execution, so the main context stays small.

The engine imposes the quality of the craft, not its kind, and the project does not know the engine exists.
Everything engine-owned lives in one committed directory, `.claude/heliotrop/`: the contract `contract.md` and, only
when needed, other engine files. Nothing outside it mentions the engine or depends on it: no CLAUDE.md block, no
engine-format documents. The project's documents (roadmap, notes, decision logs, conventions) stay in the project, in
its own locations and formats; the contract points to them and records the rules each document follows. The engine
never contains a project's paths, commands or documents.

## How it works

| Area | Behaviour | Rule |
|---|---|---|
| Roles | User: direction and decisions. Orchestrator: plans, delegates, decides, integrates. Subagents: one slice each, from a brief, with a short return. | `core/orchestrator.md` |
| Returns | A fixed skeleton of one-line fields, always present (`none` when empty): Status, Result, Versions, Deviations, Questions, Check by hand, Details; at most 12 lines and 1200 characters. Detail for the next agent goes to the document named under Details. A SubagentStop hook sends an incomplete or overlong return back once. | `skills/helio-protocol/`, `hooks/return-format.js` |
| Main context | A notice point (wrap up) and a hard point (`helio-end`, with a handover note when one is needed, then ask the user), then reminders. | core rules |
| Subagent budget | Each subagent is told near the budget, at it and past it; at the budget it returns `Status: partial` with the remaining steps. The orchestrator sizes a slice to fit before delegating it. | core rules |
| User decisions | The contract `## User decisions` says which decisions are the user's; where it is silent, the orchestrator asks when a decision is risky or irreversible. Open questions go in one message, each with a recommendation. | core rules |
| Tasks | Anything that needs reading, searching, running or editing is delegated; the orchestrator answers from its context, keeps the steering documents and does mechanical steps on results. | core rules |
| Session start | Read the contract, the working guidance, the state document and the handover note if one exists; take the first queue item or the user's topic; say the plan; work. A bare opening ("start", "continue", `/helio-start` or the handover's resume phrase) works on the queue without asking. | `core/orchestrator.md` |
| Working with the user | The user sets a goal and the orchestrator leads the team to the result, or the user thinks something through and the orchestrator is a thinking partner while the team fetches facts. | `core/working.md` |
| Failures | Conflicting returns are checked at the source; a failed slice is retried once, narrower, then goes to the user; no check is weakened. | `core/working.md` |
| Guidance | Returns, failures, briefs, slices, communication, session end: a sentence or two each. Read at session start, not injected. | `core/working.md` |
| Contract | `.claude/heliotrop/contract.md` with a fixed skeleton: Project (a map of pointers to documents, code and conventions), Language, Workflow, Checks, Documents, User decisions, Overrides, Notes. It holds pointers, document rules and engine-only preferences, never copies of project facts. Read by its absolute path at session start, not injected; subagents learn its path from `helio-protocol`. Precedence: the user, the contract, the engine. | `skills/helio-init/contract-template.md` |
| Documents | Documents the engine works through stay current, true, free of duplication and understandable without the conversation. Every document the engine writes to has rules in the contract `## Documents` (purpose, template, when to add, when to remove, size limit); where they are missing, the engine proposes rules from the `helio-write-doc` defaults (size limits, finished items deleted, recurring notes kept by count) and the user decides; until then the document is updated in place, nothing deleted or condensed. The defaults apply without a decision only to documents created from the default templates. The project's templates win over the default state and handover templates. A missing document the work needs is proposed once; declined, the engine keeps that state in `.claude/heliotrop/state.md`. | `core/orchestrator.md`, `skills/helio-write-doc/` |
| Guard | A project without a contract gets nothing: no rules, notices, on-edit check or archive. Exceptions: a 3.x contract at `.claude/contract.md` keeps working, with a line asking to run `/heliotrop:helio-init` to migrate; 2.x project notes (`.claude/project.md`) produce a single line pointing to `/heliotrop:helio-init`. | `hooks/common.js` |

The numbers (subagent budget, main-context points, reminder step, warning share, state age, return limits) are set only in
`hooks/common.js`. The rules the session receives show the values in effect for the project, including contract
overrides; the subagent budget may be set per model (`context-budget: opus 150k, sonnet 100k`), matched against the
model id in the subagent's transcript. The model of each engine agent can be set the same way
(`agent-model: researcher sonnet, verifier sonnet, default opus`; `default` covers the agents not named); the Agent-call
hook applies it to a call that gives no `model`. An explicit `model` in the call wins.

## Layout

```
.claude-plugin/marketplace.json       marketplace "heliotrop"
plugins/heliotrop/
  .claude-plugin/plugin.json
  core/orchestrator.md                core rules and session start, injected at session start (at most 8000 characters)
  core/working.md                     working guidance, read at session start
  agents/                             researcher, implementer, test-writer, reviewer, doc-writer, verifier
  skills/                             see Skills; helio-write-doc/templates/ holds the default state and handover templates
  hooks/                              SessionStart, PreToolUse (Agent), PostToolUse, SubagentStop and Stop hooks (Node.js); common.js holds the numbers
tests/hooks/test.js                   hook smoke test on synthetic input
build.bat, build.ps1                  packs the plugin into build/
build/heliotrop-<version>.zip         packed plugin, rebuilt with every release
docs/                                 design notes, decision register, roadmap, handover notes
```

## Skills

| Skill | Use |
|---|---|
| `/heliotrop:helio-init` | Runs on a setup intent. Surveys what exists, maps the project's documents in the contract `.claude/heliotrop/contract.md`, asks what the survey cannot show, and lists duplicates, contradictions and stale information with an offer to help. In an empty or near-empty directory it becomes a conversation (what, for whom, the first result, the stack) and helps start the project. Also reviews an existing setup and migrates 3.x, 2.x and 1.x projects. |
| `/heliotrop:helio-start` | Start a session, optionally with an argument (a queue item or another topic) that takes the place of the first queue item (a handover's resume phrase counts as a bare opening). Carries out the orchestrator's `## Session start` without restating it; an explicit start trigger for interactive, unattended or scheduled runs, and the resume command `helio-end` gives. |
| `/heliotrop:helio-end` | Close a session or hand the work to a new one, as a six-step checklist driven by the project's document rules: small leftovers; each touched document per its rules; the state document and its queue (where the contract maps it, else `.claude/heliotrop/state.md`); the decision record where mapped; the contract's end steps; a handover note as the handover notes' declared "when to add" rule says (default: work in flight, a trap or an open decision remains; the note is a single file the next session consumes, so the session deletes the note it started from), written where the contract maps handover notes, else in the `## Handover` section of `.claude/heliotrop/state.md`. A short report lists contract changes, gives the state and next step, and when the work continues how to resume (`/helio-start` with the handover's resume phrase). |
| `heliotrop:helio-write-doc` | Internal: quality rules for writing documents, document rules and lifecycle defaults (size limits, finished items deleted, recurring notes kept by count); default templates in `skills/helio-write-doc/templates/` (state, handover note, decisions, ADR, spec, changelog) for a new document when the project has no form of its own. |
| `heliotrop:helio-protocol` | Internal: subagent protocol with the contract path and the rule that user decisions go back to the orchestrator, preloaded into every engine agent. |

Every skill name starts with `helio-`, so the bare form (`/helio-init`, `/helio-start`, `/helio-end`) does not collide with Claude
Code's built-in commands (such as `/init`) or other plugins' skills and works as well as the full name. `helio-start`
and `helio-end` without a contract point to `/heliotrop:helio-init`.

## Hooks

| Hook | Does |
|---|---|
| SessionStart | In a project with a contract: injects the orchestrator rules with the numbers and the absolute paths of the contract and the working guidance filled in (the contract itself is read in session-start step 1, not injected); warns about a `context-budget:`, `main-context:` or `agent-model:` line that is present but invalid (its default applies); notes a contract that is empty or unreadable; with a 3.x contract adds a line asking to run `/heliotrop:helio-init`; resets the main-context notices after a compaction; deletes budget state past its age limit. Without a contract: silent, or the single legacy line for 2.x notes. |
| PreToolUse, Agent | For a call to an engine agent (`heliotrop:<name>`) that gives no `model`: sets the model from the contract's `agent-model:` line by returning the input with `model` added (`updatedInput`). An explicit `model` wins; with no line, no item for the agent, no contract or an invalid line the call is unchanged. Never blocks and grants no permission. |
| PostToolUse, Edit/Write | Runs the contract's `on-edit:` command for the edited file, passed in the `ON_EDIT_FILE` environment variable, never interpolated into the command; the command times out before the hook. A failure is reported back (`On-edit check failed for <file>`). |
| PostToolUse, every tool | Main-context and subagent-budget notices, prefixed `Main context:` and `Context budget:`. |
| Stop | In a project with a contract, copies the session's transcripts to `~/.claude/heliotrop-archive/`. |

## Agents

| Agent | Model (default) | Role |
|---|---|---|
| `heliotrop:researcher` | haiku | search and heavy reading; writes a note only where the brief names a path |
| `heliotrop:implementer` | sonnet | one scoped change plus its checks; on request reproduces and diagnoses a defect without fixing it |
| `heliotrop:test-writer` | sonnet | tests for a finished slice from its specification, or a failing reproduction test of a reported bug; reports defects |
| `heliotrop:reviewer` | opus | review of diffs and designs, including security and data safety; writes a report only where the brief names a path |
| `heliotrop:doc-writer` | sonnet | documents at the path the brief names, in the project's own form and language |
| `heliotrop:verifier` | haiku | runs checks or a checklist, reports the outcome |

The model is the agent's frontmatter default; the contract's `agent-model:` overrides it per project. Subagents never commit.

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
`/heliotrop:helio-init`. Init moves the contract to `.claude/heliotrop/contract.md` (headings kept), maps the existing
documents, searches for the engine's name outside its directory, removes the CLAUDE.md block only with your approval,
and for each 3.x-born document (roadmap, session notes) asks whether it stays as the project's own (cleaned of the
engine's name) or moves into the engine directory.

Upgrading a project from 1.x or 2.x: the engine stays inactive there until `/heliotrop:helio-init` migrates
`.claude/project.md` into the contract. The old file is removed only after approval.

Tip: set `"promptCacheTtl": "1h"` in `~/.claude/settings.json`. The orchestrator often waits on subagents longer than
5 minutes, and a plugin cannot set the main session's cache TTL.

The marketplace is a local directory, so the plugin runs in place: edits take effect at the next session start or
after `/reload-plugins`. Onboard a project with `/heliotrop:helio-init`.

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
