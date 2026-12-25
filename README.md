# Heliotrop

A project-agnostic orchestrator plugin for Claude Code and local Codex in the ChatGPT desktop app on Windows. The
orchestrator works with the user, writes briefs and judges results. Subagents do the reading and execution, so the
main context stays small.

Projects keep engine-owned files in `.claude/heliotrop/`, starting with `contract.md`. Both hosts use the same contract,
state and handover. The contract points to project documents in their own locations and formats and records the
rules each document follows. Setup can reference existing project instructions without editing them.

## How it works

| Area | Behaviour | Rule |
|---|---|---|
| Roles | User: direction and decisions. Orchestrator: plans, delegates, decides, integrates. Subagents: one slice each, from a brief, with a short return. | `core/orchestrator.md` |
| Returns | Required fields: Status, Result, Versions, Deviations, Questions, Check by hand, Details. Use `none` for empty fields and aim for 12 lines and 1200 characters. A details document is written only when the brief names one or something needed does not fit; else `Details: none`. A report with missing fields, or grossly long (above 4000 characters), is sent back once before delivery through `SubagentHandback`; the second attempt always passes, and length is held against an agent once. An agent only waiting for its own background command stops with the line `Status: waiting — <what runs>`, which is not a report. Without a hand-back the last text is checked when the agent stops. In Codex, the orchestrator checks the return when the hook cannot. | `skills/helio-protocol/` |
| Main context | One point, 200k by default. With you present (a message or an answer to a question; a question that timed out does not count) the orchestrator says so once and works on. After 30 minutes or more without either it finishes the topic, closes through `helio-end` and starts no further queue item. Codex gets one notice covering both cases and depends on attributable measurements. | core rules |
| Subagent backstop | Slices are cut by topic. At half and three quarters of the budget an agent gets one short `Context note:` that narrows what it takes on. At 200k by default an agent finishes if about 15 turns remain, else closes the coherent piece and returns `Status: partial`. The notice repeats every further 50k; a repeated one means close the piece and return partial. | core rules |
| Subagent conduct | The brief and the project's rules win over engine conventions; the return format and backstop stay. Commit, push or branch switching only when the brief says so and in a directory of the agent's own. Long commands run in the foreground when they fit the tool timeout and are awaited, not polled; a bug-fix return explains the cause. Code comments say only what the code cannot, without pointing to decisions or tasks. | `skills/helio-protocol/` |
| User decisions | The contract `## User decisions` says which decisions are the user's; where it is silent, the orchestrator asks when a decision is risky or irreversible. Open questions go in one message, each with a recommendation. | core rules |
| Tasks | Real reading, searching, running or editing is delegated. The orchestrator does a short lookup of known size itself (delegating when one leads to a second), never prints something of unknown size, keeps the steering documents and does mechanical steps on results. | core rules |
| Session start and end | Start: read the contract, working guidance, state and any handover, take your topic or the queue, say the plan and work. A bare start, continue or the resume phrase continues the queue. A full start or end defined by the contract, or a document it points to, replaces the default; single added steps keep it. Always kept: agents collected, a state the next session can start from, no overwriting a handover the session did not work from, commits as the contract allows, a final report. | `core/orchestrator.md`, `skills/helio-end/` |
| Working with the user | The user sets a goal and the orchestrator leads the team to the result, or the user thinks something through and the orchestrator is a thinking partner while the team fetches facts. | `core/working.md` |
| Failures | Conflicting returns are checked at the source; a failed slice is retried when something will be different (brief, facts, model), else it goes to the user; no check is weakened. | `core/working.md` |
| Guidance | Returns, failures, briefs, communication, session end: a few sentences each. Read at session start, not injected. | `core/working.md` |
| Contract | `.claude/heliotrop/contract.md` holds pointers, document rules and engine preferences in Project, Language, Workflow, Checks, Documents, User decisions, Overrides and Notes. Session start reads it from disk. Precedence follows the user, the contract and the engine in that order. | `skills/helio-init/contract-template.md` |
| Documents | The contract records the purpose, template, lifecycle and size limit for each document the engine writes. A declared template is binding. The six default templates carry default rules, ADRs have an index line (their default rules sit at the top of the directory's index), and an entry may add a `change` field. For existing documents without rules, the engine proposes defaults and updates in place while awaiting a decision. If the project declines a state document, the engine uses `state.md` beside its engine files. | `core/orchestrator.md`, `skills/helio-write-doc/` |
| Guard | Hooks require a contract. A legacy 3.x contract still works and prompts for migration; 1.x and 2.x project notes only prompt for setup. | `hooks/common.js` |

The engine's numbers are set only in `hooks/common.js`. The rules the session receives show the values in effect for
the project, including contract overrides. The backstop can be set per model (`context-budget: opus 180k, sonnet 160k`)
when the hook has the model ID; `main-context:` takes one value, or `<a> / <b>` where `b` counts.
With `agent-model: default sonnet, reviewer opus`, session start states each engine agent's model and the orchestrator
passes it in the call; in Claude Code a call lacking it is refused with the model to pass. Without an override nothing
is listed or refused. A value the Agent tool cannot take is ignored, reported at session start and never causes a
refusal. In Codex the Claude aliases select tiers; Haiku remains only as an alias for contracts that name it. The [tier table](adapters/codex/agent-models.json)
maps Haiku (light) to `gpt-6-luna` with low effort, Sonnet (standard) to `gpt-6.2-sol` with medium effort,
and Opus (strong) to `gpt-6.2-sol` with high effort. The start note gives each role's tier after applying
`agent-model:` overrides. For models shared by multiple tiers, applying an alias budget such as
`context-budget: opus 160k` requires spawn metadata that identifies the tier.

With `direction-document: docs/direction.md` (a path relative to the project root), Claude Code asks you before an agent
changes that document, in any checkout of the project: by a file tool, or by a shell command that names it and is not
plainly read-only. With nobody to answer, the change is refused. It is a reminder, not a security boundary: a wildcard,
a script or a merge gets past it. Codex has no such prompt for hooks, so the line does nothing there.

## Layout

```
.claude-plugin/marketplace.json       marketplace "heliotrop"
plugins/heliotrop/
  .claude-plugin/plugin.json
  core/orchestrator.md                core rules and session start, injected at session start (at most 8000 characters)
  core/working.md                     working guidance, read at session start
  agents/                             researcher, implementer, test-writer, reviewer, doc-writer, verifier
  skills/                             see Skills; helio-write-doc/templates/ holds the default state and handover templates
  hooks/                              SessionStart, PreToolUse (Agent, SubagentHandback, file and shell tools), PostToolUse, SubagentStop and Stop hooks (Node.js); common.js holds the numbers
tests/hooks/test.js                   hook smoke test on synthetic input
adapters/codex/                      Codex-specific hook configuration and handlers
scripts/stage.js                     stages both exports from the shared source
build.bat, build.ps1                  builds both archives and build/codex/
docs/                                 design notes, decision register, roadmap, handover notes
```

## Skills

| Skill | Use |
|---|---|
| `helio-init` | Survey the project and draft its contract for approval. Also reviews an existing setup and migrates a 3.x one. |
| `helio-start` | Start with the first queue item, a handover's resume phrase or an explicit topic. |
| `helio-end` | Update the project's documents and queue, record decisions, run end steps and write or consume a handover. |
| `helio-write-doc` | Internal guidance and templates for document writing and lifecycle. |
| `helio-protocol` | Internal protocol for subagent scope, checks and returns. Claude Code preloads it into engine agents. Codex briefs point native agents to it and their role file. |

In Claude Code, use `/helio-init`, `/helio-start` and `/helio-end` or their `/heliotrop:helio-…` forms. In
Codex, select the skill or use `$helio-init`, `$helio-start` and `$helio-end`. To switch hosts, run
`helio-end` in the old chat and invoke `helio-start` in a new chat at the same project with the resume phrase.
By default there is no handover note: one is written only when the next session, starting from the queue and the
project's documents alone, would go wrong or repeat work. Lasting traps and decisions move to their documents first.
A session replaces or removes only the handover note it worked from: `helio-end` rereads the handover just before
changing it, leaves every other note and adds its own below it in the same place. Session start reads them all, and
the resume phrase selects one. Map a shared handover file explicitly in the
contract or use the `## Handover` section of `state.md`.

## Hooks

| Hook | Does |
|---|---|
| SessionStart | Injects core rules, effective budgets and resolved paths. Reports invalid overrides, unreadable contracts and legacy setup. |
| PreToolUse | Claude Code refuses an engine-agent call without a model when `agent-model:` sets one, naming it, and sends a malformed `SubagentHandback` report back once. It asks you before a change to the `direction-document:`. |
| SubagentStop | Checks the last text of an engine agent that made no hand-back. |
| PostModelRequest / PostCompact | Codex records attributable input measurements and resets tracking on compaction. |
| PostToolUse | Emits available context notices and runs trusted edit checks for Claude Code Edit/Write or successful Codex `apply_patch` additions, updates and move destinations. Shell-written edits are outside this coverage. |
| Stop / SubagentStop | Archives available transcripts under the host's data directory. Claude Code uses `~/.claude/heliotrop-archive/`. Codex uses `heliotrop-archive/` under its home directory. In Claude Code, transcripts older than 30 days are permanently deleted from `~/.claude/heliotrop-archive/` and no longer archived. A daily run deletes at most the oldest two days' worth, with each transcript's `.meta.json`; age counts from the newest transcript of another session, and the first run after the upgrade deletes nothing. The Codex archive is not pruned. |

Codex context notices require a current measurement with reliable thread attribution. Some hook payloads omit
token counts, thread identity or transcript paths. In those cases the corresponding notice, automatic report
check or archive may be unavailable.

### Trust project edit checks

Both hosts require local approval for the physical project directory and the exact `on-edit:` command. Review the
command and any script it calls before approving it. Run the helper from a trusted copy of Heliotrop and pass the
contract command as a single literal argument. For example, in PowerShell:

```powershell
node "C:\path to\heliotrop\hooks\on-edit.js" trust "C:\path to\project" 'node --check {file}'
node "C:\path to\heliotrop\hooks\on-edit.js" revoke "C:\path to\project"
```

Changing the command or moving the project requires new approval. Approvals live in `~/.claude/heliotrop/on-edit/`
outside the project. Checks run from the project root within a bounded timeout. Use the `{file}` placeholder or
read the `ON_EDIT_FILE` environment variable in your check. Approving Codex plugin hooks is a separate step.

## Agents

| Agent | Claude default | Role |
|---|---|---|
| `heliotrop:researcher` | sonnet | search and heavy reading; writes a note at the path the brief names, else the protocol's default |
| `heliotrop:implementer` | sonnet | one scoped change plus its checks; on request reproduces and diagnoses a defect without fixing it |
| `heliotrop:test-writer` | sonnet | tests for a finished slice from its specification, or a failing reproduction test of a reported bug; reports defects |
| `heliotrop:reviewer` | opus | review of diffs and designs, including security and data safety; writes a report only where the brief names a path |
| `heliotrop:doc-writer` | sonnet | documents at the path the brief names, in the project's own form and language |
| `heliotrop:verifier` | sonnet | runs checks or a checklist, reports the outcome |

Codex uses the same roles as individual briefs for native subagents. When the spawn tool accepts `agent_type`
and the selected `heliotrop-<role>-<tier>` variant is available, use it. Otherwise pass the tier's
`model` and `reasoning_effort` explicitly. Start the self-contained brief with `HELIOTROP_ROLE=<role>`
and include the absolute project, contract, role, protocol and applicable preload paths. Use `fork_turns: "none"`.
Subagents commit only when the brief says so.

## Install

Both hosts require Node.js on `PATH`.

### Claude Code

```powershell
claude plugin marketplace add "<absolute path to this repository>"
claude plugin install heliotrop@heliotrop --scope user
```

The local marketplace points at `plugins/heliotrop/`. It runs in place. Edits take effect at the next session start
or after `/reload-plugins`. The Claude ZIP contains the standalone plugin with `.claude-plugin/plugin.json` at its root.

Reinstall from the old `stack` plugin (0.x):

```
claude plugin uninstall stack@agent-stack
claude plugin marketplace remove agent-stack
claude plugin marketplace add <path to this repository>
claude plugin install heliotrop@heliotrop --scope user
```

Tip: set `"promptCacheTtl": "1h"` in `~/.claude/settings.json`. The orchestrator often waits on subagents longer than
5 minutes, and a plugin cannot set the main session's cache TTL.

### Codex in the ChatGPT desktop app on Windows

1. Extract `heliotrop-ChatGPT-<version>.zip` or run `build.bat` and use the generated `build/codex/` directory.
   The marketplace root contains `.agents/plugins/marketplace.json` and `plugins/heliotrop/plugin.json`.
2. Register that root from a terminal with the Codex CLI. [Codex CLI reference](https://learn.chatgpt.com/docs/cli/reference)

   ```powershell
   codex plugin marketplace add "<absolute path to marketplace root>"
   ```

3. Install Heliotrop from the desktop plugin directory, or run `codex plugin add heliotrop@heliotrop`. Review
   the plugin's hooks in **Settings → Hooks** and trust the definitions you approve. Start a fresh local Codex
   chat in the project. [Hook review](https://learn.chatgpt.com/docs/hooks)
4. To refresh after an edit, rebuild or replace the extracted marketplace files, then restart the desktop app
   so it refreshes the installed copy. Codex loads the plugin from its cache. Review hooks again when Codex marks
   them as changed, then open a fresh chat. [Local marketplace packaging](https://developers.openai.com/plugins/build/plugins)

Codex reads project rules from `CLAUDE.md` when `~/.codex/config.toml` has
`project_doc_fallback_filenames = ["CLAUDE.md"]`; projects keep no `AGENTS.md`, and Codex reads the engine area
`.claude/heliotrop/` the same way Claude Code does.

Run `$helio-start` in the fresh chat. On every invocation, the skill runs the packaged read-only
`hooks/codex-startup.js` from the project directory. It reads the contract and prints the startup context,
including delegation instructions. With no `SessionStart` event, Heliotrop lacks the thread attribution
needed for main-context reminders. Other hook features depend on the events and data the host supplies.

When the Codex `SessionStart` hook runs in a project with a contract, it copies the role agent files
(`heliotrop-<role>-<tier>.toml`, marked `# heliotrop-managed`) to `$CODEX_HOME/agents/` or `~/.codex/agents/`, touching only
marked files. A failure is non-fatal and shows a startup note; new files may take effect only from the next session.
No `[agents] default_subagent_model` setting is needed.

End-to-end verification in the Windows desktop app is pending for startup with and without `SessionStart`,
both delegation paths, native-agent report identification, context notices and cache refresh.
This export targets local sessions.

### Set up or upgrade a project

Run `helio-init` for a new project or to request migration. Both hosts read `.claude/heliotrop/contract.md`,
then the legacy `.claude/contract.md`. A 4.x project needs no migration. A 3.x project can keep working from its
legacy contract while migration is pending; `helio-init` proposes how to handle the `CLAUDE.md` block and project
documents. 1.x and 2.x notes at `.claude/project.md` are no longer migrated; such a project needs a contract to
activate the workflow. Project paths in the contract are relative to the project root. Resolve relative Markdown
links from the file that contains them.

## Uninstall

Disable or remove Heliotrop in the host's plugin controls. For Codex CLI, use
`codex plugin remove heliotrop@heliotrop`, then delete `heliotrop-*.toml` from `~/.codex/agents/` (or
`$CODEX_HOME/agents/`) by hand. Revoke any project edit approval, then remove the project's engine
directory if you no longer need its contract or saved state. Legacy setups may also have an old contract or
instruction block. The project's own documents stay in place.

## Build

Run `build.bat` on Windows with Git and Node.js on `PATH`. One build stages and verifies
`build/heliotrop-Claude-<version>.zip`, `build/heliotrop-ChatGPT-<version>.zip` and `build/codex/`. Both archives
derive their version from the Claude manifest and use sorted entry names and fixed timestamps. The build rolls back
completed replacements if publishing either archive or the Codex marketplace fails.

## Changing the engine

This repository is the engine's source; its own working rules are in
[.claude/heliotrop/contract.md](.claude/heliotrop/contract.md) and [CLAUDE.md](CLAUDE.md). Changes are listed in
[CHANGELOG.md](CHANGELOG.md), lasting decisions in [docs/decisions.md](docs/decisions.md), the state and open work in
[docs/roadmap.md](docs/roadmap.md). Design notes: [2.0](docs/design/heliotrop-2.0.md),
[4.0](docs/design/heliotrop-4.0.md); 3.0 has no design note, its decisions are in the register.
