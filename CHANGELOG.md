# Changelog

<!-- Changes visible to users of the engine, newest version first. Versions before 1.0.0 (the `stack` plugin, 0.1.0 to
0.8.0) are described in the git log. -->

## 6.0.0 — 2026-12-27

A redesign that removes most of the engine. Upgrade: see "Moving a project from 5.x" in `README.md`.

- Two skills, `orchestrator` and `developer`, replace the injected rules and all earlier skills. Only the user starts them.
- Three agents remain: `researcher`, `implementer` and `reviewer`.
- Removed: the project contract, session start and end procedures, document templates, all hooks (context notices,
  return checks, edit checks, the direction guard, the transcript archive) and the Codex variant.
- A project has one document for the user, which its `CLAUDE.md` points to, and optionally a handover note,
  `handover.md`, beside it.

## 5.4.0 — 2026-12-25

Upgrade: no setup run needed. To use the guard, add `direction-document: <path>` to the contract `## Overrides`.

- The orchestrator evaluates an idea before anything changes: usual practice, gain, cost, strongest alternative,
  recommendation. Questions, analogies and doubts are no longer turned into documents, queue items or names.
- A recorded decision carries its date and source, and a doubt stays a doubt.
- With `direction-document:` in the contract, Claude Code asks the user before an agent changes that document. It is a
  reminder, not a security boundary, and Codex does not support it.
- The reviewer has a direction mode that may answer `do not build`.
- Rules on documents, long runs and agent models moved from the injected rules to the working guidance.
## 5.3.0 — 2026-12-23

Upgrade: no setup run needed.

- A subagent gets a `Context note:` at 50 % and at 75 % of its budget (100k and 150k by default, following
  `context-budget:`, also per model), each once: narrow what you take on, then begin nothing new. It is not the
  backstop, which is unchanged, and asks for no cut in required checks or tests.
- A return is sent back for length only above 4000 characters (was 1800 or 16 lines), and once per agent. The target
  stays 12 lines and 1200 characters.
- An agent waiting for its own background command ends its turn with `Status: waiting — <what runs>` instead of an
  empty `partial` report. The host still notifies the orchestrator of each stop; the rules say to ignore it.
- A command that fits the tool timeout runs in the foreground. The orchestrator starts longer runs with nothing to
  judge, such as a full test suite, itself, and splits briefs that hold unrelated fixes.

## 5.2.0 — 2026-12-22

Upgrade: no setup run needed; 4.x and 5.x contracts keep working. A project that keeps `context-budget:` or
`main-context:` lines keeps its own values; remove them to get the new defaults.

**Archived transcripts older than 30 days are now deleted permanently** from `~/.claude/heliotrop-archive/`, and older
ones are no longer archived. Deletion is gradual: the first run after the upgrade deletes nothing, then a daily run
removes at most the oldest two days' worth, with each transcript's `.meta.json`. Age counts from the newest transcript
of another session, so a wrong clock cannot empty the archive. This applies to Claude Code only; the Codex archive is
not pruned. Copy anything you want to keep before upgrading.

### Context and unattended work

- The main context has one point, 200k by default, in place of the notice point, hard point and reminders. If you are
  present (a message or an answer to a question; a question that timed out does not count), the orchestrator says so once and works on. After 30 minutes or more
  of your silence it finishes the current topic, closes the session and starts nothing further from the queue. In `main-context: <a> / <b>`, `b` counts; a single
  value also works.
- Subagents have one backstop, 200k by default, instead of a budget each slice is fitted to. Near the end an agent
  finishes (up to about 15 turns) or closes the current piece and returns `Status: partial`. The notice repeats every
  further 50k, and a repeated one means close the piece and return partial.

### Session start and end

- Both are shorter. A full start or end defined by the contract, or a document it points to, replaces the engine's
  steps; single added steps keep them. The safeguards stay: agents are collected, the next session can start, commits
  follow the contract and there is a final report.
- The default is no handover note. One is written only when the next session, starting from the queue and the project's
  documents alone, would go wrong or repeat work; lasting traps and decisions move to their documents first.
- A session replaces or removes only the handover note it worked from. Other notes stay and its own goes below them;
  session start reads them all and the resume phrase selects one. No more copies under `conflicts/`.

### Models and calls

- `researcher` and `verifier` default to `sonnet` instead of `haiku`.
- With an `agent-model:` line, session start lists each engine agent's model and the orchestrator passes it. A call
  without a required model is now refused with the model to pass; it is no longer added to the call.
- An `agent-model:` value the Agent tool cannot take is ignored, reported at session start and never causes a refusal.

### Agents

- A report delivered through the hand-back tool is checked before delivery. It is sent back once, only above 16 lines
  or 1800 characters or with missing fields; the second attempt passes. The target stays 12 and 1200. Without a
  hand-back the last text is checked at stop.
- The brief and the project's rules win over engine conventions; the return format and the backstop stay.
- Commit, push and branch switching happen only when the brief says so, in a working directory the agent has to itself.
- New defaults: rules for code comments (no references to decision records or tasks), waiting on a long command without
  sleeping or polling, and a plain explanation of a bug's cause in the return.
- Agents run the checks of what they changed while working and the full set once at the end, and their return names what
  they assumed, did not read or did not test.
- The orchestrator answers a question without changing anything; it proposes the change the question suggests.
- A details file is written only when the brief names one or something needed does not fit the return.
- The orchestrator does a short lookup of known size itself and never prints something of unknown size; when one lookup leads
  to a second, it delegates.

### Documents and setup

- A declared template is binding. All six default templates carry default rules, ADRs get an index line, with their
  default rules at the top of the index, and a document entry may have a `change` field.
- `helio-init` no longer migrates 1.x and 2.x setups. 3.x contracts keep working.

## 5.1.0 — 2026-12-20

- When Codex omits `SessionStart` context, `helio-start` loads it through the packaged read-only startup helper.
- Codex hosts without `agent_type` can delegate with an explicit tier and a self-contained role brief.
  The Opus and Sonnet tiers both use `gpt-6.2-sol`, with high and medium effort respectively.
- End-to-end verification in the Windows desktop app is pending.

## 5.0.0 — 2026-12-18

Upgrade: no setup run needed; a project with an `on-edit:` line needs local approval (`hooks/on-edit.js trust`)
before its check runs.

- One build produces separate Claude Code and ChatGPT archives plus a local Codex development marketplace.
  The Codex export targets local sessions in the ChatGPT desktop app on Windows. End-to-end desktop verification
  is pending.
- Both hosts share a project contract, state and handover. The engine area stays in
  `.claude/heliotrop/` and `CLAUDE.md` is the only project instruction file; Codex reads both, with
  `project_doc_fallback_filenames = ["CLAUDE.md"]` in `~/.codex/config.toml`. 4.x projects need no migration; a legacy
  3.x contract still works until the user chooses migration. At session end, a changed or ambiguous handover
  is preserved and any successor is saved separately for reconciliation.
- Codex uses native subagents with shared role briefs and the report protocol. Automatic report correction
  depends on agent identification. Context notices require attributable input measurements, and transcript
  archiving depends on paths supplied by the host. Configured model overrides remain automatic in Claude Code.
- In Codex, engine roles run as custom agents instead of inheriting the parent model: each role in three tier
  variants (`heliotrop-<role>-light|standard|strong`, from `adapters/codex/agent-models.json`), synced by a
  session-start hook to `~/.codex/agents/`. Claude model names in a contract map to tiers (haiku light, sonnet
  standard, opus strong): the start note translates them and gives each role's default tier from `agent-model:`, and
  `context-budget:` entries keyed by alias apply to Codex model ids. Uninstall leaves the agents; delete
  `heliotrop-*.toml` by hand.
- On-edit commands now require local approval for the project and exact command on both hosts. Codex checks
  successful `apply_patch` additions, updates and move destinations.

## 4.6.0 — 2026-12-14

Upgrade: no setup run needed; without an `agent-model:` line nothing changes.

### Added

- The model of each engine agent can be set in the contract `## Overrides`: `agent-model: researcher sonnet, verifier
  sonnet, default opus`. Items are `<agent> <model>` (short agent name) and an optional `default <model>` for the agents
  not named. A new PreToolUse hook on the Agent tool adds the model to a call to `heliotrop:<name>` that gives none, so
  the orchestrator no longer has to pass it; an explicit `model` in the call wins. With no override, no contract or an
  invalid line the call is unchanged (the hook never blocks and grants no permission). The context-budget hook already
  measures the model the subagent runs on, so it sees the override. Session start warns about an invalid line.

## 4.5.1 — 2026-12-07

Upgrade: no setup run needed; an existing contract works as before, but `helio-init` now proposes mapping the handover
path in it.

### Fixed

- The session start no longer assumes the handover note sits in the repository root: it takes the path from the
  contract or the document map the contract points to (relative to the document that declares it), and with no path
  mapped searches the repository by name (`**/handoff*.md`, `**/handover*.md`) before concluding there is none.
  `helio-init` maps the handover path explicitly in the contract.
## 4.5.0 — 2026-12-07

Upgrade: no setup run needed; existing `context-budget:` lines keep working.

### Added
- The subagent budget can be set per model in the contract `## Overrides`: `context-budget: opus 150k, sonnet 100k`.
  A name matches when the subagent's model id (from its transcript) contains it; a bare value (`context-budget: 120k,
  opus 150k`) covers the other models, else the default. The injected rules state the budgets in effect. A line with
  any invalid item is ignored with a session-start warning and the default applies.

## 4.4.0 — 2026-12-06

No design note: the decision is in [docs/decisions.md](docs/decisions.md). Upgrade: no setup run needed; the
contract format is unchanged.

### Changed

- A subagent's return has a fixed skeleton of one-line fields, always present (`none` when empty): Status (done,
  partial, blocked or failed with a reason), Result, Versions, Deviations, Questions, Check by hand, Details, and Files
  only for files outside the brief's scope. Hard limit: 12 lines and 1200 characters. File lists, `path:line`
  citations, detail for the next agent and process narration move to the document named under Details (the brief's
  path, else `.claude/heliotrop/returns/<agent>-<topic>.md`); a partial return names its handover file there. The
  researcher, reviewer, test-writer, verifier and implementer fill the same skeleton; Attention and Remaining go.

### Added

- `return-format.js` (SubagentStop): sends an engine agent back once when its return misses a field or passes the
  limit; the second stop always passes.
## 4.3.1 — 2026-12-06

No design note. Upgrade: no setup run needed; the contract format is unchanged.

### Changed

- The handover note is a single file the next session consumes: `helio-end` deletes the note the session started from
  and writes a new one only when work is in flight, a trap or an open decision remains. Session start reads the note
  if one exists; no note means nothing carries over and the work starts from the queue. The default template no longer
  keeps the newest N notes.
## 4.3.0 — 2026-12-06

No design note: the decisions are in [docs/decisions.md](docs/decisions.md). Upgrade: no setup run needed; the
contract format is unchanged.

### Changed

- The core documents are lean and cover engine mechanics only; project policy (who decides what, workflow, tests,
  commits) lives in the contract. The orchestrator is a lead that recommends, decides and delegates.
- Context economy becomes Tasks: anything that needs reading, searching, running or editing is delegated, with no
  numeric threshold, and a slice is sized to the budget first.
- The generic list of user decisions goes; the contract `## User decisions` declares them, and where it is silent a
  risky or irreversible decision goes to the user.
- Quality, not kind and the working guidance's Documents merge into one Documents core rule; Modes become two ways of
  working with the user; Focus and the review-findings and commit rules go.
- Briefs point to sections by heading, and a subagent reads only the named section unless the file is short.

## 4.2.0 — 2026-12-06

No design note: the decisions are in [docs/decisions.md](docs/decisions.md). Upgrade: existing projects need no setup
run, because the contract format has no breaking change (the document-rule fields are optional with defaults; skill
directories and template paths are engine-internal). Existing contracts keep working without a `/heliotrop:helio-init`
run: for a document without declared rules the engine proposes rules from the `helio-write-doc` defaults and, until
the user decides, updates it in place without deleting or condensing anything. Only the command names change: type
`/heliotrop:helio-init` (or `/helio-init`) instead of `/heliotrop:init`, and `/heliotrop:helio-end` (or `/helio-end`)
instead of `/heliotrop:end`.

### Changed

- Every skill gets the prefix `helio-`: `init` → `helio-init`, `end` → `helio-end`, `protocol` → `helio-protocol`,
  `write-doc` → `helio-write-doc` (full names `heliotrop:helio-init` and so on). The bare form (`/helio-init`) works
  because no built-in command or other plugin uses it; before, the built-in `/init` took the bare name. The old names
  have no alias. Agent names are unchanged.

- Session start injects only `core/orchestrator.md` (intro, `## Core rules`, `## Session start`), at most 8000
  characters (the test asserts it). The contract is no longer injected: Claude Code keeps about 10k characters of hook
  context and replaced the rest with a preview. Step 1 of the start reads the contract and the working guidance by
  their absolute paths (`{{contract-path}}`, `{{working-path}}`).
- The former `## Working` section moves to `core/working.md` (modes, delegation, failures, briefs, slices, focus,
  communication, documents, session end), read at session start.
- Session start is five numbered steps: read the contract and the working guidance; read the mapped state document
  (else `.claude/heliotrop/state.md`); take the first queue item and its sources, and the newest handover note when
  the opening is its resume phrase or the note is newer than the state document's last change; say the plan in one
  sentence; work. A bare opening ("start", "continue", `/helio-start` or the handover's resume phrase) builds on the
  queue instead of opening a conversation.
- "Quality, not kind" no longer says that no document type, place, template or structure is required: every document
  the engine writes to has rules the project declares in the contract `## Documents` (purpose, template, add, remove,
  limit). Where rules are missing, the engine proposes them from the `helio-write-doc` defaults and the user decides; the
  defaults apply without a decision only to documents created from the default templates. The project's templates
  win. The contract template shows the new entry format.
- Context economy, a core rule in every mode, sets the delegation threshold: a search over more than about two files
  or a reading of more than about 200 lines goes to the researcher.
- `heliotrop:helio-end` is a six-step checklist driven by the project's document rules: leftovers, documents, state
  document, decisions, end steps, handover. The handover note carries the resume phrase, work in flight, traps, open
  decisions and the first step, and is written when the handover notes' declared "when to add" rule calls for one
  (default: the work continues, or work in flight, traps or open decisions remain).
- The default main-context notice point goes from 150k to 160k. The hard point (200k) and the reminder step (50k)
  are unchanged; `main-context: <notice> / <hard>` in the contract `## Overrides` still sets both per project.

### Added

- `helio-write-doc` `## Document rules` and `## Lifecycle`: a document stays within its size limit, finished items are
  deleted, recurring notes are kept by count (default: the newest 5).
- Default template `skills/helio-write-doc/templates/state.md` (status tables and a queue, at most 150 lines); the handover
  note template is rewritten (at most 60 lines).
- Skill `/heliotrop:helio-start` (or `/helio-start`), with an optional argument: carries out the orchestrator
  `## Session start`, whose steps stay in one place; an argument (a queue item or another topic) takes the place of the
  first queue item (a handover's resume phrase counts as a bare opening). An unambiguous start trigger, also for
  unattended or scheduled runs, listed in the command menu; `helio-end` gives it as the resume command.

### Removed

- The default roadmap template (`templates/roadmap.md` of the former `write-doc` skill); the state template replaces
  it.

## 4.1.1 — 2026-11-03

### Changed

- The orchestrator's core rules and modes are written as prose again; bullets stay only for the list of user
  decisions. No rule changes.

## 4.1.0 — 2026-11-03

No design note: the decisions are in [docs/decisions.md](docs/decisions.md). Contracts written for 4.0 keep working.

### Changed

- `## Hard rules` is renamed `## Core rules`: "hard" clashed with the main-context hard point, and part of the section
  is principle rather than a limit. The intro states that the core rules always apply and all else is guidance. The
  sentences are rewritten for unambiguous parsing (lists instead of semicolon chains, the fact-placement test as an
  ordered list), and a short paragraph says where the numbers, notices and `heliotrop:` names come from.
- `Kinds of work` is replaced by `Modes` (Build, Conversation), written as guidance: how the opening suggests the
  mode, what each mode does, an unclear opening treated as a conversation, when to switch. A quick question is
  answered in either mode and is no longer a mode; Focus no longer defers small questions to the end. The mode is
  never announced to the user.
- `heliotrop:handover` is merged into `heliotrop:end`, and `/heliotrop:handover` is removed without an alias. `end`
  judges whether the work continues and then writes the handover note, so the user no longer chooses up front.
- Agent roster reviewed (no new agent, no merge): the implementer can reproduce and diagnose a defect without fixing
  it, the test-writer can write a failing reproduction test of a reported bug, the reviewer also checks security and
  data safety, the doc-writer description is shorter.

### Added

- Failure handling in the orchestrator: conflicting returns (trust neither, check the source, ask if it stays open);
  a slice that errors, returns nothing usable or does not come back (stop it, retry once narrower, then the user); a
  cap of two fix rounds, no weakening of a check, pre-existing failures reported; two slices sharing a file (finish
  the one in flight, run the other on its result, review covers the file); a default without a contract `## Workflow`
  (a non-trivial change gets a review and the project's checks).
- `protocol`: the same check failing twice for the same cause means `Status: blocked`, changing a file outside the
  brief's goal, or one another slice may be working on, means `blocked`, edits are targeted and never rewrite a whole file the agent did not create, and "never commit, push or
  switch branches" stands in one place.
- Session start adds a notice when the contract is empty or unreadable.

## 4.0.0 — 2026-11-03

Design: [docs/design/heliotrop-4.0.md](docs/design/heliotrop-4.0.md). The engine imposes the quality of the craft, not
its kind; the project does not know the engine exists.

### BREAKING

- The contract moves to `.claude/heliotrop/contract.md`, the engine's own committed directory; everything engine-owned
  lives there and nothing outside it mentions the engine. The hooks still read a 3.x `.claude/contract.md`, and session
  start then asks to run `/heliotrop:init`, which moves it (headings kept).
- No CLAUDE.md block: init no longer writes one and, when migrating, removes it only with the user's approval;
  `skills/init/claude-block-template.md` is removed. Subagents learn the contract path from the `protocol` skill, which carries its own short user-decides list.
- No imposed documents: the engine requires no document type, set, location, template or section structure, and init
  no longer proposes `docs/roadmap.md` and `docs/sessions/`. Project documents stay in the project, in its own formats;
  the contract maps them. A 3.x-born roadmap or session notes stay the project's (cleaned of the engine's name) or move
  into the engine directory, as the user chooses at migration.
- The hard rule "Engine structures" is replaced by quality, not kind: documents the engine works through are current,
  true, free of duplication, understandable without the conversation and updated after the work. The project's format
  wins over a quality rule, and the engine says so; it never restructures unasked.

### Added

- Contract skeleton: `## Project` (a map of pointers to documents, code and conventions; an entry may point outside
  files or mark a document read-only for the engine) and `## Language` (conversation language). Parsed keys are
  unchanged. A placement test decides what is recorded where: project facts in the project, engine-only preferences
  in the contract, nothing derivable from the repository.
- Missing documents: a document the work needs is proposed once. Accepted, it is created in the project without the
  engine's name and mapped; declined, the decline is recorded in the contract with the date and the engine keeps that
  state in `.claude/heliotrop/state.md`. There `end` updates the `## State of work` section and, where the contract
  maps no handover notes, `handover` replaces the `## Handover` section; session start reads the next steps from it.
- Session start warns about a `context-budget:` or `main-context:` line that is present but invalid (the default
  applies). The orchestrator checks at session start that the contract's mapped paths exist.
- Visibility: a preference recorded in the contract is read back to the user; end and handover reports list contract
  changes and give the state and next step, not only a path.
- Init in an empty or near-empty directory becomes a conversation (what, for whom, the first result, the stack) and
  helps start the project; it may list duplicates, contradictions and stale information it finds and offer help.

### Changed

- Without a contract the engine stays silent at session start; end and handover point to `/heliotrop:init`, and init
  runs on a setup intent only.
- Init, end and handover are headed soft guidance in the orchestrator's style, referring to the orchestrator's headings
  instead of repeating its rules.
- Agents and templates lose software-only and git-only assumptions (git diff, public headers, licence comparison,
  "written before implementation", a mandatory branch line). The `write-doc` templates are optional examples for a new
  document when the project has no form of its own.

### Fixed

- post-edit passes the edited file's path in the `ON_EDIT_FILE` environment variable instead of interpolating it into
  the shell command, and the command's timeout is below the hook's.

## 3.1.0 — 2026-10-31

No design note: the decisions are in [docs/decisions.md](docs/decisions.md).

### Changed

- New hard rule "Engine structures": the contract, the status document (roadmap), handover notes and the rules stay in
  the engine's structure and current; a missing one is created and recorded in the contract `## Documents`. Only the
  user exempts one ("own format").
- The contract skeleton is Workflow, Checks, Documents, User decisions, Overrides, Notes (no `## Quality`).

### Removed

- The 3.0 quality floor (mandatory verification, review and tests, the contract `## Quality`). The verifier still
  reports `NO CHECKS` when none are defined, and no check is weakened to pass.

## 3.0.0 — 2026-10-30

No design note: the decisions are in [docs/decisions.md](docs/decisions.md).

### BREAKING

- The contract `.claude/contract.md` replaces the project notes `.claude/project.md`. It has a fixed skeleton owned by
  the engine (Workflow, Quality, Checks, Documents, User decisions, Overrides, Notes); the project owns the content.
  The hook keys `context-budget:`, `main-context:` and `on-edit:` keep their names. Default values are never written
  into a contract.
- Guard: a project without `.claude/contract.md` gets nothing from the hooks (no rules, notices, on-edit check or
  archive) and `end` and `handover` say the engine is not set up. A project with 2.x notes only gets one line
  pointing to `/heliotrop:init`.
- Migration: run `/heliotrop:init` in each 2.x or 1.x project. It moves the content of `.claude/project.md` into the
  contract and the CLAUDE.md block and removes the old file after approval.

### Added

- Quality floor as a hard rule: changes are verified by running something (otherwise "not verified" with the reason),
  larger ones reviewed by an agent that did not write them, changed behaviour tested, no check weakened. Only the
  user lowers it, recorded with the reason in the contract `## Quality`. The verifier reports `NO CHECKS` when none
  are defined.
- CLAUDE.md block (`engine:begin` / `engine:end`) managed by `init`: project and layout, language, conventions,
  always/never, and a text-only warning not to edit the engine's files. It reaches custom subagents.
- `init` proposes the standard document set `docs/roadmap.md` and `docs/sessions/`; the decision register stays
  optional.
- Orchestrator rules: kinds of work as a mode selector, a section on the user's intent, the notice point as planning
  the landing; Focus and Communication depend on the mode.
- `hooks/common.js` holds all numbers and the shared contract parsing; `session-start.js` fills the placeholders
  `{{context-budget}}`, `{{main-notice}}`, `{{main-hard}}` and `{{main-remind}}` in the rules with the values in
  effect for the project.

### Changed

- Notice prefixes drop the engine name: `Context budget:`, `Main context:`, `On-edit check failed for`.
- Single sources: the return format only in `protocol`, reserved user decisions in the orchestrator's hard rules
  (`protocol` carries a short category list for subagents), numbers only in `common.js`; subagents never commit, the
  orchestrator commits only as the contract says and after approval.
- Project-bound text and template comments no longer name the engine (except the engine-boundary paragraph of the
  CLAUDE.md block); terms: contract, subagent.

### Removed

- The `guide` skill.
- The prompt-cache notice (hook code, state field and tests); the install tip for `"promptCacheTtl": "1h"` stays in
  the README.
- The hard rule on two writing agents (Slices already keeps parallel work on disjoint files).
- Engine-repo specifics in generic skills.

## 2.1.0 — 2026-10-30

### Changed

- Core rules: a short "Kinds of work" paragraph. Conversation, design and architecture sessions think with the user
  (subagents only fetch facts and do heavy reading), record decisions as they are made and end with decisions and next
  steps, plus a handover note when the build continues elsewhere; a one-off question gets a direct answer without a
  report.

## 2.0.0 — 2026-10-30

Design: [docs/design/heliotrop-2.0.md](docs/design/heliotrop-2.0.md). A 1.x contract keeps working as project notes.

### Changed

- Redesign into a short engine: the core (`core/orchestrator.md`) holds four hard rules (main context, subagent
  budget, what the user decides, no shared files between writing agents) and guidance with reasons instead of
  procedure. Total engine Markdown is about half of 1.x.
- Project notes replace the contract: `.claude/project.md` is optional, free-form and short, and `session-start.js`
  injects it after the core. Without notes the hooks run on defaults and the session suggests `/heliotrop:init`. The
  optional lines `context-budget:`, `main-context:` and `on-edit:` are still read anywhere in the file.
- `init` orients and asks instead of auditing: one researcher slice surveys the project, a short conversation covers
  only what the survey cannot show, then it writes short notes and a pointer line in CLAUDE.md. CLAUDE.md and existing
  documents are not restructured without approval.
- `end` and `handover` are simplified; `handover` writes a handover note (`docs/sessions/YYYY-MM-DD-<topic>.md` by
  default) in place of session files.
- `write-doc` and `protocol` are shrunk; templates are optional suggestions.
- Hooks: same thresholds, shorter messages.

### Removed

- Session kinds, triage, the `plan` skill, light mode, slice-size arithmetic and the `Size` field, code maps and
  review markers as engine concepts.
- Templates `contract-template.md`, `report-template.md`, `architecture` and `research-note`; the notes template
  `skills/init/notes-template.md` and the `handover-note` template are new.
- The 0.x (`stack`) contract migration in `init`.

### Compatibility

- A 1.x contract keeps working as project notes; `init` offers once to rewrite it as notes. Existing documents are
  never touched by the upgrade.

## 1.2.1 — 2026-10-30

### Fixed

- Hooks run in exec form (`command: "node"` plus `args`), with no shell: they no longer depend on Git Bash on
  Windows, and Claude Code's notice about a hook run in PowerShell is gone.

## 1.2.0 — 2026-10-30

### Changed

- The engine points the user to the roadmap: `init` creates it in a project that has none, the guide at the end of
  `init` closes with a link to it as the place to follow progress, and the closing message of `end` and `handover`
  says in one line that it was updated.
- Triage: in a session with a set focus, an unrelated side question, side task or decision is acknowledged in one
  line and handled at the end of the session (Deferred), where it costs least; done at once only when it blocks the
  work, the user asks for it now, or it needs no reading.

## 1.1.0 — 2026-10-30

Design: [docs/design/heliotrop-1.1.md](docs/design/heliotrop-1.1.md). A 1.0 contract keeps working unchanged.

### Added

- Roadmap (`roadmap:`, default `docs/roadmap.md`), the user's command center and the project's only status document:
  where the project stands, what waits for the user, stages with ticked and open steps, later ideas, known problems.
  Engine template `skills/write-doc/templates/roadmap.md`. `plan` adds multi-session stages; `end` and `handover` tick
  finished steps and rewrite the state; triage parks new topics under Later.
- Contract `## Language` line `user documents:` (default: the conversation language) for documents written for the
  user, in 1.1 the roadmap. The language rule lives only in `write-doc` `## Language`.
- `build.bat` (wrapper for `build.ps1`) packs the plugin into `build/heliotrop-<version>.zip` (plugin at the zip root); the zip for 1.0.0 is
  committed.

### Changed

- The roadmap replaces the backlog; the `backlog` template is removed. A 1.0 contract's `backlog:` is read as
  `roadmap:`, and its file is converted to the roadmap form on the next `end` or `handover`; `init` migration renames
  the key.
- `doc-writer` takes the document language from `write-doc` `## Language` (1.0 looked for a per-entry language that
  the contract never had).
- Repository renamed to `TheBlokOfficial/Heliotrop`; local folder `Heliotrop`.

## 1.0.0 — 2026-10-30

Redesign of the `stack` plugin (0.8.0) as Heliotrop. Design: [docs/design/heliotrop-1.0.md](docs/design/heliotrop-1.0.md).

### Added

- Session kinds `build`, `design`, `talk`, `research`, `debug`, `review`, inferred from the request; the kind sets
  whether a session file is opened, what is delegated and which end-report sections are written.
- Triage of user messages during work (in focus, side question, new topic with its cost and three options).
- Explaining: consequences the user likely does not see are stated with a recommendation; contract field
  `guidance: explain | brief`.
- Main-context notices for the orchestrator at 150k and 200k tokens (hard point: hand over), then every further 50k;
  contract field `main-context:`. Reset after a compaction.
- Prompt-cache notice when the main session writes the cache with a 5-minute TTL; `init` checks the TTL settings.
- Standard document set: session journal, decision register `docs/decisions.md`, backlog `docs/backlog.md`; `end`
  promotes lasting decisions and updates the backlog.
- Engine document templates in `skills/write-doc/templates/` (`decisions`, `backlog`, `architecture`, `spec`, `adr`,
  `changelog`, `research-note`), used with `template: engine`.
- Light mode without a contract: triage, explaining and the context and cache notices.
- Skills `handover` (state, Next briefs and backlog for a fresh session) and `guide` (how Heliotrop works in this
  project).
- Hook smoke test `tests/hooks/test.js`.

### Changed

- Name: plugin and marketplace `heliotrop`, directory `plugins/heliotrop/`, namespace `heliotrop:`; archive
  `~/.claude/heliotrop-archive/`; hook messages start with `Heliotrop`. Reinstall steps in the README.
- Terminology: a session is one conversation with the user; a slice is one subagent's unit of work only.
- Contract template: `## Documents` replaces `## Document types`; `context-budget:` and `main-context:` in one
  `## Budgets` section (values accept `k`); `guidance:` under `## Language`; `type:` removed.
- `init` audits the existing documentation through researcher slices, maps it into `## Documents` and offers to
  migrate 0.x contracts; it ends with the `guide` skill.
- Token count for every budget: input plus cache creation plus cache read (output dropped).
- The subagent budget check also runs without a contract (default 100k).
- One brief format (`Agent`, `Goal`, `Read`, `Size`, `Constraints`, `Done when`, `Return`) in the rules, `plan` and the
  session file template; the session file is created at the start from the template, whose path the SessionStart hook
  appends to the rules.
- Budget rules only in the orchestrator rules' `## Budgets`; code maps and `Read` lines prefer `path#symbol`.

### Removed

- The `"shell"` field in `hooks.json`.
- Session metrics script, session doctor agent and `diagnostics/` (for now; they stay in the git history). The
  transcript archive keeps collecting data for their return.
