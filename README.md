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
| Returns | Required fields: Status, Result, Versions, Deviations, Questions, Check by hand, Details. Use `none` for empty fields and keep the return within 12 lines and 1200 characters. Put detail for the next agent in the document under Details. The hook requests one correction for a recognized engine agent. In Codex, the orchestrator checks the return when the hook cannot. | `skills/helio-protocol/` |
| Main context | A notice point to wrap up and a hard point to run `helio-end`, then reminders. Codex notices depend on attributable measurements. | core rules |
| Subagent budget | The orchestrator sizes a slice to fit before delegating. At a measured budget limit the subagent returns `Status: partial` with the remaining steps. | core rules |
| User decisions | The contract `## User decisions` says which decisions are the user's; where it is silent, the orchestrator asks when a decision is risky or irreversible. Open questions go in one message, each with a recommendation. | core rules |
| Tasks | Anything that needs reading, searching, running or editing is delegated; the orchestrator answers from its context, keeps the steering documents and does mechanical steps on results. | core rules |
| Session start | Read the contract, working guidance, state and any handover. Use the user's topic or the queue, announce the plan and work. A bare start, continue or the handover's resume phrase can continue the queue. | `core/orchestrator.md` |
| Working with the user | The user sets a goal and the orchestrator leads the team to the result, or the user thinks something through and the orchestrator is a thinking partner while the team fetches facts. | `core/working.md` |
| Failures | Conflicting returns are checked at the source; a failed slice is retried once, narrower, then goes to the user; no check is weakened. | `core/working.md` |
| Guidance | Returns, failures, briefs, slices, communication, session end: a sentence or two each. Read at session start, not injected. | `core/working.md` |
| Contract | `.claude/heliotrop/contract.md` holds pointers, document rules and engine preferences in Project, Language, Workflow, Checks, Documents, User decisions, Overrides and Notes. Session start reads it from disk. Precedence follows the user, the contract and the engine in that order. | `skills/helio-init/contract-template.md` |
| Documents | The contract records the purpose, template, lifecycle and size limit for each document the engine writes. For existing documents without rules, the engine proposes defaults and updates in place while awaiting a decision. If the project declines a state document, the engine uses `state.md` beside its engine files. | `core/orchestrator.md`, `skills/helio-write-doc/` |
| Guard | Hooks require a contract. A legacy 3.x contract still works and prompts for migration; 1.x and 2.x project notes only prompt for setup. | `hooks/common.js` |

The numbers (subagent budget, main-context points, reminder step, warning share, state age, return limits) are set only in
`hooks/common.js`. The rules the session receives show the values in effect for the project, including contract
overrides. Budgets can be set per model (`context-budget: opus 150k, sonnet 100k`) when the hook has the model ID.
In Claude Code, `agent-model: researcher sonnet, verifier sonnet, default opus` sets the model for calls without
an explicit model. In Codex the Claude aliases select tiers. The [tier table](adapters/codex/agent-models.json)
maps Haiku (light) to `gpt-6-luna` with low effort, Sonnet (standard) to `gpt-6.2-sol` with medium effort,
and Opus (strong) to `gpt-6.2-sol` with high effort. The start note gives each role's tier after applying
`agent-model:` overrides. For models shared by multiple tiers, applying an alias budget such as
`context-budget: opus 160k` requires spawn metadata that identifies the tier.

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
adapters/codex/                      Codex-specific hook configuration and handlers
scripts/stage.js                     stages both exports from the shared source
build.bat, build.ps1                  builds both archives and build/codex/
docs/                                 design notes, decision register, roadmap, handover notes
```

## Skills

| Skill | Use |
|---|---|
| `helio-init` | Survey the project and draft its contract for approval. Also reviews an existing setup and can migrate older projects. |
| `helio-start` | Start with the first queue item, a handover's resume phrase or an explicit topic. |
| `helio-end` | Update the project's documents and queue, record decisions, run end steps and write or consume a handover. |
| `helio-write-doc` | Internal guidance and templates for document writing and lifecycle. |
| `helio-protocol` | Internal protocol for subagent scope, checks and returns. Claude Code preloads it into engine agents. Codex briefs point native agents to it and their role file. |

In Claude Code, use `/helio-init`, `/helio-start` and `/helio-end` or their `/heliotrop:helio-…` forms. In
Codex, select the skill or use `$helio-init`, `$helio-start` and `$helio-end`. To switch hosts, run
`helio-end` in the old chat and invoke `helio-start` in a new chat at the same project with the resume phrase.
Before consuming a handover, the session rechecks the startup location and contents. If they changed or the note
cannot be identified safely, it preserves the existing contents and saves any successor under `conflicts/` in the
active engine area. Map a shared handover file explicitly in the contract or use the `## Handover` section of
`state.md`.

## Hooks

| Hook | Does |
|---|---|
| SessionStart | Injects core rules, effective budgets and resolved paths. Reports invalid overrides, unreadable contracts and legacy setup. |
| PreToolUse | Claude Code applies `agent-model:` to engine-agent calls with no explicit model. |
| PostModelRequest / PostCompact | Codex records attributable input measurements and resets tracking on compaction. |
| PostToolUse | Emits available context notices and runs trusted edit checks for Claude Code Edit/Write or successful Codex `apply_patch` additions, updates and move destinations. Shell-written edits are outside this coverage. |
| Stop / SubagentStop | Archives available transcripts under the host's data directory. Claude Code uses `~/.claude/heliotrop-archive/`. Codex uses `heliotrop-archive/` under its home directory. |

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
| `heliotrop:researcher` | haiku | search and heavy reading; writes a note only where the brief names a path |
| `heliotrop:implementer` | sonnet | one scoped change plus its checks; on request reproduces and diagnoses a defect without fixing it |
| `heliotrop:test-writer` | sonnet | tests for a finished slice from its specification, or a failing reproduction test of a reported bug; reports defects |
| `heliotrop:reviewer` | opus | review of diffs and designs, including security and data safety; writes a report only where the brief names a path |
| `heliotrop:doc-writer` | sonnet | documents at the path the brief names, in the project's own form and language |
| `heliotrop:verifier` | haiku | runs checks or a checklist, reports the outcome |

Codex uses the same roles as individual briefs for native subagents. When the spawn tool accepts `agent_type`
and the selected `heliotrop-<role>-<tier>` variant is available, use it. Otherwise pass the tier's
`model` and `reasoning_effort` explicitly. Start the self-contained brief with `HELIOTROP_ROLE=<role>`
and include the absolute project, contract, role, protocol and applicable preload paths. Use `fork_turns: "none"`.
Subagents leave commits to the orchestrator.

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
documents. Projects with 1.x or 2.x notes at `.claude/project.md` need migration to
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
