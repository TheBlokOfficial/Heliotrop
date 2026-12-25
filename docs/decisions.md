# Decisions

<!-- Decision register: one entry per lasting decision (one that binds later sessions), newest first. The `helio-end` skill
adds the lasting decisions of a session. A changed decision gets a new entry
that names the one it replaces; the old entry gets `Superseded by: <date> <title>`. Entries before 2026-10-30 were
reconstructed from commit messages; their source is the commit. -->

## 2026-12-25: Ideas are evaluated before they are recorded

- Decision: the injected rules open with `## Partnership`: only a clear instruction changes something, an idea gets an
  evaluation, a recorded decision carries its source. The contract may name one `direction-document:`, whose change a
  hook puts before the user. The reviewer may judge whether something should be built at all.
- Reason: in KamReimagined, remarks became binding documents within seconds, and the known drawbacks stayed in internal
  notes. Written rules against this existed and did not act, so the change itself is the trigger.
- Not proven: old and new rules were not compared on real conversations; the user judges them in normal sessions.
- Supersedes in part: 2026-10-21 Targeted reading and owned interpretation (messages turned into requirements).
## 2026-12-23: Early context notes, a loose length limit and a waiting line

- Decision: a subagent gets one note at 50 % and one at 75 % of its backstop, with a prefix of their own. A return is
  refused for length only above 4000 characters and once per agent. An agent only waiting for its background command
  ends its turn with one `Status: waiting` line; the orchestrator runs long suites itself.
- Reason: agents reached 200-250k with no signal before the backstop; a complete report was refused at 2186
  characters and rewritten with content lost; waiting agents were made to deliver empty `partial` reports, which used
  up their one hand-back.
- Supersedes in part: 2026-12-22 One subagent backstop and one main-context point, both 200k (no earlier signal).

## 2026-12-22: Boundary test between engine and project

- Decision: a rule belongs to the engine when agents in a completely different project would make the same mistake
  without it; otherwise it is the project's. The engine says how agents work, the project what is true there and what its
  owner wants. A mistake that is the same but solved differently by reasonable projects gets an engine default the
  project may replace. In doubt it stays in the project until there is evidence. The test lives in the repository's
  contract and this register, not in the orchestrator rules.
- Reason: one intuitive test for what goes where, at no context cost in other projects.

## 2026-12-22: One subagent backstop and one main-context point, both 200k

- Decision: slices are cut by topic before launch, not fitted to a budget. A backstop (200k by default, `context-budget:`,
  also per model) makes the agent estimate what is left: up to about 15 turns it finishes, else it closes the coherent
  piece and returns `Status: partial`; the notice repeats every further 50k, and a further one means close the piece and
  return partial. The main context has one point (200k,
  `main-context:`; in `<a> / <b>` the second counts). With the user present the orchestrator mentions it once and works
  on; after 30 minutes or more without a genuine user message or answer to a question (a timed-out question does not count) it finishes the topic, closes through `helio-end` and
  starts no queue item. A session told the present form first still gets the unattended form once.
- Reason: in 578 subagents on 5.5 models there was no cost cliff or rise in tool errors up to 200k; a successor spends a
  median 148k input-token equivalents before its first edit and pays off only with more than about 20 remaining turns at
  150k and 13 at 200k. Reasoning quality was not measured, so the level is a judgment. The main point exists so that
  unattended work stops; a present user decides alone.
- Supersedes: 2026-10-30 Main-context points 150k / 200k; 2026-12-06 Main-context notice point 160k; 2026-10-28 Budget
  notices let finished work verify; 2026-10-25 ~100k slice ceiling.

## 2026-12-22: The orchestrator passes the model; defaults are sonnet or opus

- Decision: agent defaults are the `sonnet` or `opus` aliases; researcher and verifier move from `haiku` to `sonnet`,
  and the Codex `haiku` tier stays as an alias for contracts that use it. With `agent-model:`, session start states each
  engine agent's effective model and the orchestrator passes it. The hook denies a call lacking a required model and
  names it, instead of rewriting the input. Without an override nothing is listed or denied. A value the Agent tool cannot
  take is ignored, reported at session start and never causes a denial.
- Reason: the owner wants no haiku default; in auto mode the host refuses a call whose input a hook changed after review
  (15 refusals in the transcript archive).
- Supersedes: 2026-12-14 Agent model set by the contract, applied by a hook.

## 2026-12-22: The return hook judges the delivered report, with headroom

- Decision: the hook checks the `SubagentHandback` message (`input.message`) before delivery and sends it back once;
  the second attempt passes. Without a hand-back it checks the last text at SubagentStop. The target stays 12 lines /
  1200 characters; only above 16 / 1800, or with missing fields, is a return rejected.
- Reason: the hook judged the last text, so it blocked valid reports and missed malformed ones; a return slightly over
  the target is not worth another turn.
- Supersedes in part: 2026-12-06 Fixed return skeleton with a hard limit (what is checked and the rejection limit).

## 2026-12-22: Session start and end are defaults a project may replace

- Decision: both are shorter. A full definition of the start or end in the contract, or a document it points to, replaces
  the engine's steps; single added steps keep the defaults. The engine keeps the safeguards: collect agents, leave a
  state the next session can start from, never overwrite a handover this session did not work from, commit as the
  contract allows, give a final report. A replaced start still reads the handover.
- Reason: projects define their own session start and end, and two sets of steps conflicted.

## 2026-12-22: A session changes only the handover note it worked from

- Decision: the default is no note. One is written only when the next session, starting from the queue and the project's
  documents alone, would go wrong or repeat work; lasting traps and decisions move to their documents first. In one
  project the note was changed in 84 commits and deleted in one, and its latest version held a lasting fact, a repeated
  queue item and decisions already recorded.
- Decision: `helio-end` rereads the handover just before changing it, replaces or removes only the note the session
  worked from, leaves every other note (including one changed since it was read) and adds its own below it in the same
  place. Session start reads them all and the resume phrase selects one. No startup record and no `conflicts/` copies.
  After a compaction, when the read text is gone, the topic decides: a note about this session's work is its own to
  replace.
- Reason: the recorded exact content could be lost in compaction, which kept a consumed note and left the next session
  starting from a stale one; a note set aside in a separate directory was not read at the next start. A parallel rewrite
  on the same topic after a compaction is the accepted weak case.
- Supersedes in part: 2026-12-18 Shared project state with guarded handover consumption (the startup record, the
  comparison and the separate successor copies); 2026-12-06 The handover note is a single consumed file (one note).

## 2026-12-22: How agents work: lookups, git, precedence, comments, long commands, fixes, details

- Decision: the orchestrator does a short lookup of known size itself and never lists or prints something of unknown size
  (use an index, a limit or an agent); when one lookup leads to a second it delegates; no output-trimming hook. A subagent commits, pushes or switches branches only when
  the brief says so and in a working directory of its own. The brief and the project's rules win over engine
  conventions; the return format and backstop stay. Code-comment rules move into `helio-protocol`. A long command runs
  in the background or with a long timeout and is awaited, never polled. A bug-fix return says why the bug happened and
  why the fix removes the cause. A details file is written only when the brief names one or something the next step needs
  does not fit the return.
- Reason: large listings were rare in the archive; a commit in a shared tree can take in another agent's changes; agents
  copy the references of their brief into code comments instead of explaining the code; the rest pass the boundary test.
- Supersedes in part: 2026-12-06 Lean core documents (every read is delegated; sizing a slice to the budget).

## 2026-12-22: Declared document templates are binding

- Decision: a template a project declares is binding. All six default templates carry default rules (purpose, add,
  change, remove, limit); the ADR ones sit at the top of the directory's index. ADRs get an index line and are looked
  up in the index. A contract document entry may have a
  `change` field.
- Reason: four templates had no rules to propose, and without an index an agent lists the whole record directory.
- Supersedes in part: 2026-12-06 Every document the engine writes to has declared rules (templates as mere defaults).

## 2026-12-22: Archived transcripts are kept 30 days

- Decision: transcripts older than 30 days are deleted permanently from `~/.claude/heliotrop-archive/` and no longer
  archived, never from `~/.claude/stack-archive/` or `~/.claude/projects/`. The Codex archive is not pruned. Age counts
  from the newest transcript of another session; a daily run deletes at most the oldest two days' worth, with each
  transcript's `.meta.json`; the first run after the upgrade deletes nothing. Deletion is permanent, and a wrong clock
  must not empty the archive.
- Reason: the archive grew without limit (about 1.5 GB).

## 2026-12-22: Migration from 1.x and 2.x leaves helio-init

- Decision: `helio-init` no longer migrates them; 3.x contracts keep working.
- Reason: the path serves projects that may no longer exist.

## 2026-12-22: AGENTS.md is a tracked pointer to CLAUDE.md

- Decision: the repository tracks a short `AGENTS.md` telling the reader to read and follow `CLAUDE.md`; no symlink.
- Reason: Codex creates the file on its own with a converted copy of `CLAUDE.md`, which drifts.
- Supersedes in part: 2026-12-18 Engine area stays in .claude/heliotrop, CLAUDE.md as the only instruction file (no
  `AGENTS.md`).

## 2026-12-20: Codex startup and delegation follow host capabilities

- Decision: when the host omits `SessionStart` context, `helio-start` renders it through the read-only packaged
  `hooks/codex-startup.js`. When the spawn tool lacks `agent_type` or the tier variant is unavailable, the
  orchestrator passes explicit model and effort with a role-marked brief and preload paths. Sonnet and Opus
  share `gpt-6.2-sol` at different effort levels, as defined in the [tier table](../adapters/codex/agent-models.json).
- Reason: some desktop tool surfaces omit startup context or custom-agent selection. A shared model ID requires
  spawn metadata to distinguish tier-specific budgets.
- Supersedes in part 2026-12-18 Codex model tiers translate contract model names (model selection and budget attribution).

## 2026-12-18: Codex model tiers translate contract model names

- Decision: the Claude aliases are tiers: haiku = light, sonnet = standard, opus = strong. The Codex build generates
  each role in three variants `heliotrop-<role>-light|standard|strong` (model and effort from the tier table
  `adapters/codex/agent-models.json`) and drops the unsuffixed files; the sync removes the stale marked ones. The Codex
  start note maps contract model names (and ids containing them) to variants, tells the orchestrator never to pass a
  model parameter, and gives each role's default tier from the contract's `agent-model:` line, else its Claude
  frontmatter model. Codex budgets translate the model id to its alias, so `context-budget: opus 160k, sonnet 100k`
  applies. Claude behavior is unchanged.
- Reason: contracts name Claude models in prose and overrides; Codex could not honor them, and its "pass no model"
  rule conflicted with a contract that says to pass one.
- Source: user decision for 5.0.0.
- Supersedes in part 2026-12-18 Codex roles as custom agents with their own model (the unsuffixed agents and the
  Claude-only `agent-model:`).
- Superseded in part by: 2026-12-20 Codex startup and delegation follow host capabilities (model selection and budget attribution).

## 2026-12-18: Engine area stays in .claude/heliotrop, CLAUDE.md as the only instruction file

- Decision: the engine area in projects stays `.claude/heliotrop/` as in 4.x; `.heliotrop/` is never used. Projects
  keep everything agent-related under `.claude/` and `CLAUDE.md` as the only instruction file, with no `AGENTS.md`.
  Codex reads the same area, and its project rules from `CLAUDE.md` through `project_doc_fallback_filenames` in
  `~/.codex/config.toml`. The older 3.x fallback stays; 4.x projects need no migration.
- Reason: the plugin is Claude-first and Codex is a guest; one agent directory and one instruction file keep the
  project clean. No released version used `.heliotrop/`, so no compatibility path is needed.
- Source: user decision, 2026-12-18.
- Superseded in part by: 2026-12-22 AGENTS.md is a tracked pointer to CLAUDE.md
- Supersedes in part the `.heliotrop/` location and the 4.x migration in 2026-12-18 Shared project state with guarded handover consumption.

## 2026-12-18: Codex roles as custom agents with their own model

- Decision: the Codex build generates `heliotrop-<role>.toml` agents with model and reasoning effort mapped from the
  Claude alias (`adapters/codex/agent-models.json`; an unmapped alias fails the build). A Codex session-start hook
  syncs the marked files to `$CODEX_HOME/agents/` or `~/.codex/agents/`. The orchestrator spawns
  `agent_type: heliotrop-<role>` with a self-contained brief, not a full-history fork.
- Reason: Codex plugins cannot bundle agents, and a hook cannot change a spawn's model without granting permission;
  agent files are the only reliable per-role route. Without them every subagent ran on the flagship model.
- Source: user decision for 5.0.0.
- Replaces the model inheritance in 2026-12-18 One engine, two local plugin exports.
- Superseded in part by: 2026-12-18 Codex model tiers translate contract model names (the unsuffixed agents, `agent-model:` Claude-only)

## 2026-12-18: One engine, two local plugin exports

- Decision: maintain shared rules, skills, roles and hook logic in the Claude plugin tree. Keep Codex-specific
  handlers in an adapter and derive both archives and the Codex development marketplace in a single build.
  Codex uses native subagents with role briefs and model inheritance. Hook responses rely on attributable data
  from the host, with an orchestrator check when automatic report validation is unavailable.
- Reason: keep the Claude development loop and ship a local Windows desktop package without duplicating engine rules.
- Source: user decision for 5.0.0. [Implementation brief](sessions/heliotrop-5.0-brief.md)
- Limits the 2026-12-14 model-hook decision below to Claude Code.
- Superseded in part by: 2026-12-18 Codex roles as custom agents with their own model (model inheritance)

## 2026-12-18: Shared project state with guarded handover consumption

- Decision: new setups use `.heliotrop/`. Both hosts read the same active contract and state, including legacy
  4.x and 3.x setups. Migration requires approval. Before consuming a shared handover, recheck its selected
  location and exact contents against startup. Preserve competing changes and save a needed successor separately.
- Reason: allow resumption across hosts while preserving work from overlapping sessions.
- Source: user decision for 5.0.0.
- Supersedes in part the 2026-12-06 decisions on consuming handovers and the legacy fallback state location.
- Superseded in part by: 2026-12-18 Engine area stays in .claude/heliotrop, CLAUDE.md as the only instruction file (the `.heliotrop/` location and 4.x migration); 2026-12-22 A session changes only the handover note it worked from (the guard)

## 2026-12-18: Explicit local approval for project edit checks

- Decision: both hosts require approval outside the checkout for the physical project directory and exact
  `on-edit:` command. The user grants and revokes approval with the hook helper.
- Reason: a checkout's contract can declare the command while authorization remains with the local user.
- Source: user decision for 5.0.0. [Implementation brief](sessions/heliotrop-5.0-brief.md)

## 2026-12-14: Agent model set by the contract, applied by a hook

- Decision: the contract `## Overrides` line `agent-model: <agent> <model>, ..., default <model>` sets the model of
  engine agents; a PreToolUse hook on the Agent tool adds it to a call that gives no `model` (explicit wins, invalid or
  missing line changes nothing). The frontmatter model stays the default.
- Reason: the frontmatter model cannot be changed per project, and relying on the orchestrator to pass `model` on
  every call failed whenever it forgot.
- Source: Heliotrop 4.6.0
- Scope updated by 2026-12-18 One engine, two local plugin exports.
- Superseded by: 2026-12-22 The orchestrator passes the model; defaults are sonnet or opus

## 2026-12-06: Fixed return skeleton with a hard limit

- Decision: a subagent returns a fixed skeleton of one-line fields, each always present (`none` when empty): Status,
  Result, Versions, Deviations, Questions, Check by hand, Details, and Files only outside the brief's scope; at most
  12 lines and 1200 characters. Detail for the next agent moves to the document named under Details, never into the
  return; what affects the orchestrator's next decision stays in the return even at a second line. A SubagentStop
  hook sends an over-limit or incomplete return back once.
- Reason: measured returns ran 25-40 lines against a ~10-line contract; the orchestrator used only status, result,
  version changes, deviations, questions, split proposals, conflicts and checks by hand, and skipped the rest.
- Source: Heliotrop 4.4.0
- Superseded in part by: 2026-12-22 The return hook judges the delivered report, with headroom
## 2026-12-06: The handover note is a single consumed file

- Decision: the handover note is one file the next session consumes. The session deletes the note it started from at
  its end and writes a new one only when work is in flight, a trap or an open decision remains. No note means nothing
  carries over: start from the queue.
- Why: with notes written only when work stayed in flight and the newest N kept, a session that left nothing in flight
  was followed by one that read a stale "newest" note.
- Superseded in part by 2026-12-18 Shared project state with guarded handover consumption.
- Superseded in part by: 2026-12-22 A session changes only the handover note it worked from (one note)

## 2026-12-06: Lean core documents: engine mechanics only, the orchestrator as a lead

- Decision: the engine imposes only the cooperation of user, orchestrator and subagents and its own mechanics (context
  budget, handover, document discipline); project policy (who decides what, workflow, tests, commits) lives in the
  contract. The orchestrator is a lead that recommends, decides and delegates. Context economy becomes Tasks: anything
  that needs reading, searching, running or editing is delegated, with no numeric threshold; the orchestrator itself
  answers from its context, keeps the steering documents and does mechanical steps on results. A slice is sized to the
  budget before it is delegated. The generic list of user decisions goes (orchestrator and `helio-protocol`): the
  contract `## User decisions` declares them, and where it is silent a risky or irreversible decision goes to the
  user. Quality, not kind and the working guidance's Documents merge into one Documents core rule; Modes become two
  ways of working with the user; Focus and the review-findings and commit rules in the working guidance go. Briefs
  point to sections by heading, and a subagent reads only the named section unless the file is short or it needs all
  of it.
- Reason: the core documents reach every session; process prescriptions, unproven thresholds and duplicates cost
  context and made the orchestrator a task relay, and small lookups by the orchestrator flooded its context.
- Source: user decision, 2026-12-06 (document cleanup review)
- Supersedes: 2026-12-06 Delegation threshold as a core rule; in part 2026-11-03 Core rules and modes in the
  orchestrator (Modes, Focus)
- Superseded in part by: 2026-12-22 How agents work (delegating every read; sizing a slice to the budget)

## 2026-12-06: Skill names carry the `helio-` prefix; upgrade without a setup run

- Decision: every engine skill name starts with `helio-`: `init` → `helio-init`, `end` → `helio-end`, `protocol` →
  `helio-protocol`, `write-doc` → `helio-write-doc`; full names `heliotrop:helio-init` and so on, and the bare form
  (`/helio-init`) works. Agents keep their names. The old names get no alias. Upgrade path: a release states whether
  existing projects need a setup run. 4.2.0 needs none, because the contract format has no breaking change (the
  document-rule fields are optional with defaults; skill directories and template paths are engine-internal); users
  type `/heliotrop:helio-init` (or `/helio-init`) instead of `/heliotrop:init`, and likewise for `helio-end`. A new
  skill `helio-start` (optional argument: a queue item or topic in place of the first queue item; a handover's resume
  phrase counts as a bare opening) only points to the orchestrator `## Session start`, which keeps the steps; it is the
  explicit start trigger, also for unattended runs, and the resume command `helio-end` gives. Handover notes keep a neutral resume phrase (uninstall test).
- Reason: the built-in `/init` (which writes a CLAUDE.md) took the bare name, so typing `/init` never reached the
  engine. A plugin skill's bare name works only when no other command uses it, and Claude Code does not define which
  plugin wins when two plugins have a skill of the same name. A prefix avoids checking each name against a growing
  built-in list.
- Source: user decision, 2026-12-06 (roadmap items H7 and H8)

## 2026-12-06: Short injection, contract read at session start

- Decision: the session-start hook injects only `core/orchestrator.md` (intro, `## Core rules`, `## Session start`),
  at most 8000 characters, asserted by the hook test. The contract is not injected; the former `## Working` section is
  `core/working.md`. Session start has five numbered steps: read the contract and the working guidance by their
  absolute paths; read the mapped state document (else `.claude/heliotrop/state.md`); take the first item of its queue,
  that item's sources, and the newest handover note when the opening is its resume phrase or the note is newer than
  the state document's last change; say the plan in one sentence; work. A bare opening ("start", "continue",
  `/helio-start` or the handover's resume phrase) builds on the queue, not a conversation, so an unattended session is
  never blocked. `heliotrop:helio-end` is a six-step checklist driven by the project's document rules. Minor version 4.2.0.
- Reason: the hook injected about 22 KB in one project. Claude Code keeps about 10k characters of hook context and
  replaces the rest with a preview and a file path, so an agent that did not read that file never saw the contract.
  The engine also had no size check.
- Source: user decision, 2026-12-06, after findings from a real project session that day
- Supersedes in part: 2026-10-30 Contract with an engine-owned skeleton (the contract injected at session start)

## 2026-12-06: Every document the engine writes to has declared rules

- Decision: replaces the 4.0 principle that no document type, place, template or structure is required. Every
  document the engine writes to has rules the project declares in the contract `## Documents`: purpose, template, when
  to add, when to remove, size limit. Where rules are missing, the engine proposes them from the `helio-write-doc` defaults
  (`## Lifecycle`: a size limit holds, finished items are deleted, recurring notes are kept by count, default the
  newest 5); the user decides. The defaults apply without a decision only to documents created from the default
  templates; a document without rules is updated in place, nothing deleted or condensed. The project's templates win. Default templates: `state.md` (status tables and a
  queue, at most 150 lines) and `handover-note.md` (resume phrase, work in flight, traps, open decisions, first step;
  at most 60 lines); the roadmap template is removed. Contracts written for 4.0 and 4.1 keep working with no migration
  and no `/heliotrop:helio-init` run. The uninstall test still holds.
- Reason: with no required structure, project documents grew into unbounded prose, and `helio-write-doc` had no lifecycle
  rules for growth, removal or retention.
- Source: user decision, 2026-12-06, after findings from a real project session that day
- Supersedes in part: 2026-11-03 Quality, not kind: no imposed documents (no type, template or structure required)
- Superseded in part by: 2026-12-22 Declared document templates are binding

## 2026-12-06: Main-context notice point 160k

- Decision: the default main-context notice point is 160k instead of 150k. The hard point stays 200k and the reminder
  step past it 50k; the contract `## Overrides` line `main-context: <notice> / <hard>` still sets both per project.
- Reason: the owner raised it after real sessions; at 150k the notice cut work short.
- Source: user decision, 2026-12-06
- Supersedes in part: 2026-10-30 Main-context points 150k / 200k (the default notice point)
- Superseded by: 2026-12-22 One subagent backstop and one main-context point, both 200k

## 2026-12-06: Delegation threshold as a core rule

- Decision: Context economy is a core rule in every mode: a search over more than about two files or a reading of
  more than about 200 lines goes to `heliotrop:researcher`, or a built-in read-only search agent when cheaper. The
  main-context points stay absolute values, changed only through the contract `## Overrides`.
- Reason: delegation was guidance, not a core rule. Conversation mode set no limit on the orchestrator's own reading,
  and an orchestrator was seen doing research itself.
- Source: user decision, 2026-12-06, after findings from a real project session that day
- Superseded by: 2026-12-06 Lean core documents: engine mechanics only, the orchestrator as a lead

## 2026-11-03: Core rules and modes in the orchestrator

- Decision: the section `## Hard rules` is `## Core rules`; the intro states that the core rules always apply and all
  else is guidance. `Kinds of work` is replaced by `Modes` (Build, Conversation), written as guidance: the opening
  suggests the mode, an unclear opening is treated as a conversation, the mode changes when the work does, and the
  user is never told which mode is in use. A quick question is answered in either mode and is not a mode; Focus no
  longer defers small questions to the end. The section is not called "Workflow", which is a contract heading. The
  section's sentences are written for unambiguous parsing (lists, the fact-placement test as an ordered list), and a
  short paragraph says where the numbers, notices and `heliotrop:` names come from. Minor version
  4.1.0.
- Reason: "hard" was overloaded with the main-context hard point, and part of the section is principle, not a hard
  limit; a quick question is a case of either mode, not a third.
- Source: user decision, 2026-11-03
- Superseded in part by: 2026-12-06 Short injection, contract read at session start (the modes moved to
  `core/working.md`; a bare opening is a build on the queue); 2026-12-06 Lean core documents: engine mechanics only,
  the orchestrator as a lead (Modes and Focus removed)

## 2026-11-03: One closing skill: `end` absorbs `handover`

- Decision: `heliotrop:handover` is merged into `heliotrop:end`, and `/heliotrop:handover` is removed with no alias.
  `end` judges whether the work continues (something left, the main-context hard point, the user carrying on in a new
  session) and then writes the handover note and says how to resume. The main-context hard point runs `end`. A new
  topic moving to its own session does not run `end`; Focus parks it.
- Reason: two commands made the user choose up front whether a session is a handover.
- Source: user decision, 2026-11-03
- Supersedes in part: 2026-10-30 Handover note replaces session files (only `handover` writes a note)

## 2026-11-03: Failure handling and a slimmer agent protocol

- Decision: the orchestrator handles failure cases by rule. Conflicting returns: trust neither, check the source, ask
  the user if it stays open. A slice that errors, returns nothing usable or does not come back: stop it if possible,
  retry once with a narrower brief, then the user. Fixes are capped at two rounds, a check is never weakened, a
  failure that predates the work is reported, not fixed. Two slices sharing a file: finish the one in flight, run the
  other on its result, the review covers the file. Without a contract `## Workflow`, a non-trivial change gets a review
  and the project's checks. `protocol`: the same check failing twice for the same cause means `Status: blocked`; changing
  a file outside the brief's goal, or one another slice may be working on, means `blocked`; edits are targeted and never rewrite a whole file the agent did not create;
  "never commit, push or switch branches" stands in one place. Session start notices a contract that is empty or
  unreadable. The agent roster stays as it is (no new agent, no merge); the implementer may reproduce and diagnose a
  defect without fixing it, the test-writer may write a failing reproduction test of a reported bug, the reviewer also
  checks security and data safety.
- Reason: without a rule each of these cases is improvised, and an unhandled failure costs more than the sentence that
  covers it.
- Source: user decision, 2026-11-03

## 2026-11-03: The engine stays out of the project

- Decision: everything engine-owned lives in `.claude/heliotrop/` (the contract, other engine files only when needed),
  committed as a whole; volatile state stays in the OS temp directory. Nothing outside it mentions the engine or
  depends on it: no CLAUDE.md block, no README section, no engine-format documents; the engine directory may
  reference the project, never the reverse. Claude Code's `.claude/settings.json` is tool configuration, not a leak.
  Uninstall test: after deleting the directory, nothing outside mentions the engine, nothing breaks, and every project
  document is correct as of its last update. Subagents learn the contract path from the `protocol` skill, which
  carries its own short user-decides list; there is no CLAUDE.md channel and no SubagentStart hook. Major version
  4.0.0.
- Reason: 3.x leaked into user projects (the CLAUDE.md block, a proposed document set, imposed templates, the
  "Engine structures" rule), and the projects came to depend on the engine's conventions.
- Source: user decision, 2026-11-03 (model in [design/heliotrop-4.0.md](design/heliotrop-4.0.md))
- Supersedes: 2026-10-30 CLAUDE.md block and a text-only engine boundary

## 2026-11-03: Contract in the engine directory, mapping the project

- Decision: the contract is `.claude/heliotrop/contract.md`; its presence (or a 3.x `.claude/contract.md`, read until
  `/heliotrop:init` migrates it, with a session-start line asking to) is the guard. Without a contract the engine
  stays silent at session start, end and handover point to `/heliotrop:init`, and init runs on a setup intent only.
  The skeleton adds `## Project` (a map: where each document lives, what it is for, its format, where the code is when
  not obvious; entries may point outside files or mark a document read-only) and `## Language` to Workflow, Checks,
  Documents, User decisions, Overrides and Notes; parsed keys are unchanged. Placement test: a fact true without the
  engine lives in the project and the contract only points to it; a fact meaningful only to work with the engine lives
  in the contract; a fact derivable from the repository is not recorded. Session start warns about a number line that
  is present but invalid; the orchestrator, not a hook, checks that mapped paths exist.
- Reason: the contract is the engine's file and belongs in the engine's directory; pointers instead of copies keep
  project facts in one place.
- Source: user decision, 2026-11-03 (model in [design/heliotrop-4.0.md](design/heliotrop-4.0.md))
- Supersedes in part: 2026-10-30 Guard by contract presence (the path and the silent end and handover); 2026-10-30
  Contract with an engine-owned skeleton (the path and the headings)

## 2026-11-03: Quality, not kind: no imposed documents

- Decision: the engine requires no document type, set, location, template or section structure. Documents it works
  through are current, true, free of duplication, understandable without the conversation and updated after the work;
  it applies these rules to what it writes, reports problems in what it reads and never restructures unasked. Where
  the project's format conflicts with a quality rule, the project's format wins and the engine says so. The `write-doc`
  templates are optional examples. A missing document the work needs is proposed once: accepted, it is created in the
  project without the engine's name and mapped; declined, the decline is recorded in the contract with the date and
  the engine keeps that state in `.claude/heliotrop/state.md`. A preference recorded in the contract is read back to
  the user; end and handover reports list contract changes and give the state and next step. Agents and templates
  lose software-only and git-only assumptions.
- Reason: the frame the engine imposes is the quality of the craft; its own document structures made projects depend
  on it.
- Source: user decision, 2026-11-03 (model in [design/heliotrop-4.0.md](design/heliotrop-4.0.md))
- Supersedes: 2026-10-31 Quality floor withdrawn, engine structures rule instead; 2026-10-30 Init proposes the
  standard document set; 2026-10-30 The engine points the user to the roadmap
- Supersedes in part: 2026-10-30 Handover note replaces session files (the default path); 2026-10-30 Roadmap as the
  user's command center (the default path and the roadmap as the required status document)
- Superseded in part by: 2026-12-06 Every document the engine writes to has declared rules (no type, template or
  structure required)

## 2026-10-31: Quality floor withdrawn, engine structures rule instead

- Decision: the 3.0 quality floor (mandatory verification, review and tests, the contract `## Quality`) is withdrawn.
  A hard rule "Engine structures" replaces it: the contract, the status document (roadmap), handover notes and the
  rules stay in the engine's structure and current; a missing one is created and recorded in the contract
  `## Documents`; only the user exempts one ("own format"). The contract skeleton is Workflow, Checks, Documents, User
  decisions, Overrides, Notes. The verifier's `NO CHECKS` and the ban on weakening a check stay. Minor version 3.1.0.
- Reason: the frame the engine is meant to impose is its communication structures, not a testing mandate; the floor
  misread that intent.
- Source: [CHANGELOG](../CHANGELOG.md), 3.1.0
- Supersedes: 2026-10-30 Quality floor as a hard rule
- Supersedes in part: 2026-10-30 Contract with an engine-owned skeleton (the heading Quality)
- Superseded by: 2026-11-03 Quality, not kind: no imposed documents

## 2026-10-30: 3.0 is built without a design note

- Decision: engine 3.0 is built from a shared specification carried in the briefs, with no note in `docs/design/`; the
  decisions are recorded in this register and the changes in the CHANGELOG. Narrows the practice of one design note per
  larger change.
- Reason: a design note costs a session of its own, and the briefs can carry the specification of a change whose
  decisions are already taken.
- Source: user decision, 2026-10-30

## 2026-10-30: Init proposes the standard document set

- Decision: `init` proposes `docs/roadmap.md` (status) and `docs/sessions/` (handover notes), mapping an equivalent
  document the project already has instead of creating a duplicate. The decision register stays optional: mapped if
  the project keeps one, created later when the work needs it. The paths go into the contract `## Documents`.
- Reason: a status document and handover notes are what a fresh session needs to resume; a register pays off only once
  decisions accumulate.
- Source: [CHANGELOG](../CHANGELOG.md), 3.0.0
- Supersedes in part: 2026-10-30 Init orients and asks (documents only for a real gap)
- Superseded by: 2026-11-03 Quality, not kind: no imposed documents

## 2026-10-30: Removed in 3.0: guide, prompt-cache notice, two-writers rule

- Decision: removed: the `guide` skill (the agent answers questions about the engine directly); the prompt-cache notice
  with its hook code, state field and tests (the README keeps a one-line tip for `"promptCacheTtl": "1h"`); the hard
  rule that two writing agents never touch the same files (the Slices guidance already keeps parallel slices on
  disjoint files). Engine-repo specifics leave the generic skills.
- Reason: the guide duplicated what the agent can explain; the cache notice has no effect once the TTL is set and is a
  pure add-on; the two-writers rule had no recorded reason and duplicated Slices.
- Source: [CHANGELOG](../CHANGELOG.md), 3.0.0
- Supersedes in part: 2026-10-30 Prompt-cache TTL notice; 2026-10-30 Hard rules only where they prevent real harm
  (the fourth rule); 2026-10-30 The engine points the user to the roadmap (the guide after `init`)

## 2026-10-30: Numbers have one source

- Decision: the engine's numbers (subagent budget, main-context points, reminder step, warning share, state age) are
  constants only in `plugins/heliotrop/hooks/common.js`; the tests import them. `session-start.js` fills the
  placeholders `{{context-budget}}`, `{{main-notice}}`, `{{main-hard}}` and `{{main-remind}}` in the orchestrator rules
  with the values in effect for the project. No other engine file states them. Notice prefixes drop the engine name
  (`Context budget:`, `Main context:`, `On-edit check failed for`).
- Reason: a number stated in several files drifts apart; the substitution keeps the rules and the hooks consistent
  with contract overrides.
- Source: [CHANGELOG](../CHANGELOG.md), 3.0.0

## 2026-10-30: CLAUDE.md block and a text-only engine boundary

- Decision: `init` manages a block between `<!-- engine:begin -->` and `<!-- engine:end -->` in the project's root
  `CLAUDE.md`: project and layout, language, conventions, always/never, and a fixed engine-boundary paragraph (the
  engine is tooling, not the project; its name stays out of the project's files; its own files are not edited;
  problems are reported to the user). `init` creates the file if missing and never touches text outside the markers.
  The boundary is a textual warning only; no hook blocks edits.
- Reason: Claude Code loads CLAUDE.md into the main session and into custom subagents, but not into the built-in
  Explore and Plan agents, so project facts every agent needs belong there. A blocking hook was not adopted.
- Source: user decision, 2026-10-30
- Supersedes in part: 2026-10-30 Init orients and asks (the pointer line in CLAUDE.md)
- Superseded by: 2026-11-03 The engine stays out of the project

## 2026-10-30: Quality floor as a hard rule

- Decision: the orchestrator's hard rules hold a quality floor: a change to behaviour is verified by running something
  or reported as "not verified" with the reason; a larger change gets a review slice by an agent that did not write it;
  changed behaviour gets tests where a test setup exists (otherwise one proposal to the user); no check is weakened,
  skipped or rewritten to pass. Only the user lowers the floor, recorded with the reason in the contract `## Quality`;
  stricter bars need no approval. The implementer reports "not verified"; the verifier without defined checks reports
  `NO CHECKS`, never PASS.
- Reason: without a floor, quality depended on whatever the project notes happened to say, and an agent that cannot run
  a check could still report success.
- Source: [CHANGELOG](../CHANGELOG.md), 3.0.0
- Supersedes in part: 2026-10-30 Hard rules only where they prevent real harm (the set of hard rules)
- Superseded by: 2026-10-31 Quality floor withdrawn, engine structures rule instead

## 2026-10-30: Guard by contract presence

- Decision: the existence of `.claude/contract.md` (nearest from the session directory upwards) is the initialisation
  marker. Without it every hook does nothing and prints nothing (no rules, notices, on-edit check or archive), and
  `end` and `handover` say the engine is not set up; `init` always works. The one exception is `.claude/project.md`
  without a contract: session-start emits a single line that the engine is inactive until `/heliotrop:init` migrates
  the notes.
- Reason: an engine that injects its rules into every project, set up or not, acts where nobody asked for it; the
  legacy line keeps 2.x projects from going silent without a trace.
- Source: [CHANGELOG](../CHANGELOG.md), 3.0.0
- Supersedes: 2026-10-30 The core loads in every session
- Superseded in part by: 2026-11-03 Contract in the engine directory, mapping the project (the path and the silent end
  and handover)

## 2026-10-30: Contract with an engine-owned skeleton

- Decision: `.claude/contract.md` replaces the project notes `.claude/project.md`. The headings (Workflow, Quality,
  Checks, Documents, User decisions, Overrides, Notes) and their order belong to the engine, each with a one-line
  comment; the content belongs to the project and empty sections may stay empty. The hook keys `context-budget:`,
  `main-context:` and `on-edit:` keep their names and are read anywhere in the file. Default values are never written
  into a contract, so they do not freeze per project; Overrides holds only real deviations. The contract is injected
  at session start; subagents read it themselves. Major version 3.0.0, because 2.x projects need `/heliotrop:init`.
- Reason: free-form 2.x notes gave neither the project nor the agents a frame to rely on; the 1.x contract was too
  costly, and this skeleton is short and freezes no values.
- Source: [CHANGELOG](../CHANGELOG.md), 3.0.0
- Supersedes: 2026-10-30 Project notes replace the contract
- Superseded in part by: 2026-10-31 Quality floor withdrawn, engine structures rule instead (the heading Quality)
- Superseded in part by: 2026-11-03 Contract in the engine directory, mapping the project (the path and the headings)
- Superseded in part by: 2026-12-06 Short injection, contract read at session start (the contract injected at session
  start)

## 2026-10-30: Hard rules only where they prevent real harm

- Decision: the core holds four hard rules: main-context points (150k: hand reading to subagents; 200k: no new agents,
  `handover`), the subagent budget (default 100k), the decisions reserved for the user, and no shared files between
  writing agents. Everything else is guidance, each item with its reason, which the orchestrator may adapt without
  logging.
- Reason: 1.x wrote procedure as rules, so sessions paid for ceremony instead of judgment; a rule that cannot be
  applied to an unusual case without its reason belongs in guidance.
- Source: [design/heliotrop-2.0.md](design/heliotrop-2.0.md), sections Hard rules and Guidance
- Superseded in part by: 2026-10-30 Quality floor as a hard rule (the set of hard rules); 2026-10-30 Removed in 3.0:
  guide, prompt-cache notice, two-writers rule (the fourth rule)

## 2026-10-30: Project notes replace the contract

- Decision: `.claude/project.md` is optional, free-form and short; `session-start.js` injects it after the core at
  session start. The hooks read the optional lines `context-budget:`, `main-context:` and `on-edit:` anywhere in the
  file, so a 1.x contract keeps working. Precedence: the user, then the project notes, then the engine. Replaces the
  contract as the project's interface to the engine.
- Reason: a required structure made every project pay for sections it did not use; notes of a few lines are cheap to
  inject and are known without a tool call.
- Source: [design/heliotrop-2.0.md](design/heliotrop-2.0.md), section Project notes and Resolved questions 1
- Supersedes in part: 2026-10-30 Light mode without a contract; 2026-10-21 Project specifics only in the contract
  (the place stays `.claude/project.md`, the required structure goes)
- Superseded by: 2026-10-30 Contract with an engine-owned skeleton

## 2026-10-30: Init orients and asks

- Decision: `init` surveys the project through one researcher slice, then asks only what the survey cannot show, each
  question with a recommendation; it writes short project notes and one pointer line in CLAUDE.md. It never imposes
  a document model, never restructures CLAUDE.md or existing documents without approval, and suggests a document only
  for a real gap (status lost between sessions, decisions that keep being re-discussed). A 1.x contract is offered a
  one-time rewrite as notes, keeping its content. Replaces the documentation audit.
- Reason: a fixed document set and an audit cost every project the same effort, whether or not it had the gap.
- Source: [design/heliotrop-2.0.md](design/heliotrop-2.0.md), section Init
- Superseded in part by: 2026-10-30 CLAUDE.md block and a text-only engine boundary (the pointer line); 2026-10-30
  Init proposes the standard document set (documents only for a real gap)

## 2026-10-30: Concepts removed in 2.0

- Decision: removed as engine concepts: session kinds, triage classification, the deviation log, Deferred, slice-size
  arithmetic and the `Size` field, code maps, review markers, the `plan` skill, light mode, the session file created
  at session start, and the 0.x migration path in `init`. A project may keep code maps or review markers in its notes.
  Focus on one topic is guidance, not classification.
- Reason: they were inferred behaviour or ceremony that duplicated other rules; the budget hook already enforces the
  ceiling that the size arithmetic estimated.
- Source: [design/heliotrop-2.0.md](design/heliotrop-2.0.md), section Removed concepts

## 2026-10-30: Handover note replaces session files

- Decision: only `handover` writes a note about a session (default `docs/sessions/YYYY-MM-DD-<topic>.md`, per the
  project notes); nothing is written at session start, and `end` gives a short report in the conversation. Replaces
  the session file as the engine's session record.
- Reason: a file created at the start and kept up to date through the session cost turns in every session, while
  only a session that ends by handing over needs a written record.
- Source: [design/heliotrop-2.0.md](design/heliotrop-2.0.md), sections Removed concepts and Skills
- Superseded in part by: 2026-11-03 Quality, not kind: no imposed documents (the default path); 2026-11-03 One
  closing skill: `end` absorbs `handover` (only `handover` writes a note)

## 2026-10-30: The core loads in every session

- Decision: `core/orchestrator.md` is injected at the start of every session, with or without project notes; without
  notes the hooks run on defaults and the session suggests `/heliotrop:init`. There is no light mode.
- Reason: the core is short enough to load always, so a project without notes gets the same context points and
  budgets.
- Source: [design/heliotrop-2.0.md](design/heliotrop-2.0.md), sections Removed concepts and Resolved questions 4
- Supersedes: 2026-10-30 Light mode without a contract
- Superseded by: 2026-10-30 Guard by contract presence

## 2026-10-30: Unrelated side requests are handled at the end of the session

- Decision: in a session with a set focus, a side question, side task or decision unrelated to the focus is
  acknowledged in one line and goes to Deferred, worked off before `end`; at once only when it blocks the work or
  changes what it delivers, the user asks for it now, or it needs no reading. Narrows the 1.0 triage rule that answered
  short side questions at once.
- Reason: everything loaded mid-session is re-sent on every later turn, so unrelated work costs least at the end.
- Source: [sessions/2026-10-30-command-center.md](sessions/2026-10-30-command-center.md)
- Superseded in part by: 2026-10-30 Concepts removed in 2.0 (Deferred; side requests now fall under the focus guidance)

## 2026-10-30: The engine points the user to the roadmap

- Decision: `init` creates the roadmap when a project has none; the guide after `init` and the closing message of
  `end` and `handover` point to it in one line with a link.
- Reason: the roadmap is the user's command center; the user should know where to follow progress without being
  lectured.
- Source: [sessions/2026-10-30-command-center.md](sessions/2026-10-30-command-center.md)
- Superseded in part by: 2026-10-30 Removed in 3.0: guide, prompt-cache notice, two-writers rule (the guide)
- Superseded by: 2026-11-03 Quality, not kind: no imposed documents

## 2026-10-30: Engine versioning: minor by default, major only for a redesign

- Decision: patch for a fix that changes no rule; minor for every change to rules, skills, agents, hooks or the contract
  interface that a contract of an earlier version of the same major keeps working with (new keys have defaults, renamed
  keys stay readable); major only for a redesign of the engine, decided by the user. Rule in `.claude/project.md`
  `## Rules`; replaces the rule that made every new contract key a major version.
- Reason: additive contract changes do not break existing projects, and a major number should mark a redesign.
- Source: [sessions/2026-10-30-command-center.md](sessions/2026-10-30-command-center.md)
- Superseded in part by: 2026-10-30 Contract with an engine-owned skeleton (the rule is kept in the contract
  `## Notes`; the contract path)

## 2026-10-30: Roadmap as the user's command center

- Decision: the roadmap (`roadmap:`, default `docs/roadmap.md`) replaces the backlog as the project's only status
  document: where the project stands, what waits for the user, stages with ticked and open steps, later ideas, known
  problems. Finished steps are ticked, not deleted; a finished stage collapses to one line. A 1.0 contract's
  `backlog:` is read as `roadmap:`. Replaces the backlog part of "Standard document set".
- Reason: the user works from one status document, and a backlog that deletes finished items never shows the whole
  plan.
- Source: [design/heliotrop-1.1.md](design/heliotrop-1.1.md), section 1
- Superseded in part by: 2026-11-03 Quality, not kind: no imposed documents (the default path and the roadmap as the
  required status document)

## 2026-10-30: Language of user documents

- Decision: contract `user documents:` (default: the conversation language) sets the language of documents written
  for the user to work from, in 1.1 the roadmap; `documents:` covers all other documents. The rule lives only in the
  `write-doc` skill's `## Language`.
- Reason: the user reads the roadmap, not the technical documents, which stay in the project's document language.
- Source: [design/heliotrop-1.1.md](design/heliotrop-1.1.md), section 2

## 2026-10-30: Repository and folder named Heliotrop, packed plugin in build/

- Decision: the GitHub repository is `TheBlokOfficial/Heliotrop` (was `agent-stack`; the earlier repository of that
  name, the Witcher 3 mod, is now `Heliotrop-W3`) and the local folder is `D:\Projekty\Heliotrop`. `build.bat` (wrapper for
  `build.ps1`) packs `plugins/heliotrop/` into `build/heliotrop-<version>.zip`, committed with each release. Replaces the folder part of
  "Name Heliotrop, version 1.0.0".
- Reason: one name for the plugin, marketplace, repository and folder; a ready archive for installs without a
  marketplace.
- Source: user decision, 2026-10-30

## 2026-10-30: Metrics and the session doctor removed for now

- Decision: the session metrics script, the doctor agent and `diagnostics/` leave the repository; they stay in the git
  history and return later. The Stop hook keeps archiving transcripts to `~/.claude/heliotrop-archive/`.
- Reason: they are not adapted to the 1.0 names yet; the archive keeps the data they will need.
- Source: Heliotrop 1.0 implementation (CHANGELOG 1.0.0); return tracked in [roadmap.md](roadmap.md)

## 2026-10-30: The engine repository has its own contract

- Decision: rules for working on the engine live in `.claude/project.md`; the engine's rules live in
  `plugins/heliotrop/`. Hooks are tested on synthetic input (`tests/hooks/test.js`), never on a live session.
- Reason: the engine runs in place, so a change takes effect in every project from the next session.
- Source: [design/heliotrop-1.0.md](design/heliotrop-1.0.md), section 14
- Superseded in part by: 2026-10-30 Contract with an engine-owned skeleton (the file is now `.claude/contract.md`)

## 2026-10-30: Name Heliotrop, version 1.0.0

- Decision: plugin and marketplace `heliotrop`, directory `plugins/heliotrop/`, namespace `heliotrop:`, archive
  `~/.claude/heliotrop-archive/`, state `<tmp>/heliotrop-context-budget/`; every hook message starts with `Heliotrop`.
  The repository folder stays `agent-stack`.
- Reason: the redesign changes the contract interface (major version); messages with one prefix are recognisable in
  any transcript.
- Source: [design/heliotrop-1.0.md](design/heliotrop-1.0.md), section 1
- Superseded in part by: 2026-10-30 Repository and folder named Heliotrop, packed plugin in build/ (folder name)

## 2026-10-30: Session and slice are distinct terms

- Decision: a session is one conversation with the user and has a focus; a slice is one subagent's unit of work and
  nothing else.
- Reason: rules that used "slice" for the session were ambiguous about whose budget and scope they meant.
- Source: [design/heliotrop-1.0.md](design/heliotrop-1.0.md), section 2

## 2026-10-30: Soft session kinds

- Decision: six kinds (`build`, `design`, `talk`, `research`, `debug`, `review`) set the session file, the delegation
  and the end-report sections. The orchestrator infers the kind and never asks the user to choose; a shift is logged.
- Reason: one build-shaped procedure for every session made conversations and research pay for steps they do not need.
- Source: [design/heliotrop-1.0.md](design/heliotrop-1.0.md), section 3
- Superseded by: 2026-10-30 Concepts removed in 2.0

## 2026-10-30: Triage of messages during work

- Decision: each message is in focus, a side question or a new topic. A new topic gets its cost here and three
  options (backlog, new session via `handover`, switch focus); the user decides and the orchestrator never refuses.
- Reason: a new topic in a large session pays for the whole context on every further turn.
- Source: [design/heliotrop-1.0.md](design/heliotrop-1.0.md), section 4
- Superseded by: 2026-10-30 Concepts removed in 2.0 (classification; the focus guidance remains)

## 2026-10-30: Explaining consequences

- Decision: a consequence the user likely does not see (cost, risk, conflict with a recorded decision, a better
  alternative) is stated in 1-3 sentences with a recommendation; contract `guidance: explain | brief`, default
  `explain`. Brevity rules bind reports and progress messages, not explanations the user asks for.
- Reason: the earlier brevity rules suppressed explanations the user needed to decide.
- Source: [design/heliotrop-1.0.md](design/heliotrop-1.0.md), section 5

## 2026-10-30: Main-context points 150k / 200k

- Decision: the hook reports the main thread's context at the notice point (default 150k: reading moves to
  subagents) and the hard point (default 200k: no new agents, `handover`), then every further 50k; contract
  `main-context:`. Tokens = input + cache creation + cache read, for main and subagents.
- Reason: 200k is a cost and quality limit, not the model window; 1M-window models auto-compact only near ~967k.
- Source: [design/heliotrop-1.0.md](design/heliotrop-1.0.md), section 6
- Superseded in part by: 2026-12-06 Main-context notice point 160k (the default notice point)
- Superseded by: 2026-12-22 One subagent backstop and one main-context point, both 200k

## 2026-10-30: Prompt-cache TTL notice

- Decision: when the main session writes the cache with a 5-minute TTL, one notice; the orchestrator offers
  `"promptCacheTtl": "1h"` in user settings and writes it only after approval. Subagents keep 5m.
- Reason: the orchestrator often waits on subagents longer than 5 minutes; one idle gap costs ~2.5x on 5m vs ~2.1x on
  1h, and a plugin cannot set the main session's TTL.
- Source: [design/heliotrop-1.0.md](design/heliotrop-1.0.md), section 7
- Superseded by: 2026-10-30 Removed in 3.0: guide, prompt-cache notice, two-writers rule

## 2026-10-30: Standard document set

- Decision: session journal, decision register (`docs/decisions.md`) and backlog (`docs/backlog.md`) by default; an
  existing ADR directory or roadmap replaces them. The start reads the contract, the backlog and the newest Next
  briefs only; `end` promotes lasting decisions and updates the backlog. Engine templates in
  `skills/write-doc/templates/`.
- Reason: decisions and open items scattered over session files had to be re-read to be found.
- Source: [design/heliotrop-1.0.md](design/heliotrop-1.0.md), section 8
- Superseded in part by: 2026-10-30 Roadmap as the user's command center (backlog)
- Superseded in part by: 2026-10-30 Init orients and asks (the default document set); 2026-10-30 Handover note
  replaces session files (the session journal)

## 2026-10-30: Light mode without a contract

- Decision: without `.claude/project.md` the engine injects triage, explaining and the main-context and cache
  sections, runs the budget and cache checks, writes no files and archives nothing.
- Reason: the cost controls help in every project; the full workflow needs a contract.
- Source: [design/heliotrop-1.0.md](design/heliotrop-1.0.md), section 9
- Superseded by: 2026-10-30 The core loads in every session

## 2026-10-30: Init audits existing documentation

- Decision: `init` audits the project's documents through researcher slices, maps them into `## Documents`, proposes
  fixes and restructures only after approval; it checks the cache TTL and ends with `guide`.
- Reason: a contract that does not say where existing documents are leaves every session to search for them.
- Source: [design/heliotrop-1.0.md](design/heliotrop-1.0.md), section 10
- Superseded by: 2026-10-30 Init orients and asks

## 2026-10-30: One brief format, one place per rule

- Decision: one brief field list (`Agent`, `Goal`, `Read`, `Size`, `Constraints`, `Done when`, `Return`) in the
  orchestrator rules, used by `plan` and the session file template. Budget rules live only in `## Budgets`. Code maps
  and `Read` lines prefer `path#symbol` over line ranges.
- Reason: copies of a rule drift apart; symbols survive edits that shift line numbers.
- Source: [design/heliotrop-1.0.md](design/heliotrop-1.0.md), sections 12-13
- Superseded in part by: 2026-10-30 Concepts removed in 2.0 (the field list with `Size`, `plan`, code maps)

## 2026-10-28: Budget notices let finished work verify

- Decision: past the slice budget, the build, tests and commit of finished work may still run; from +20% the agent
  stops. At the 80% warning the agent estimates what is left and returns `partial` at once when it needs more than
  ~6 tool calls. `Size` counts the named reading twice and keeps the expected peak at ~80k.
- Reason: a fresh agent pays more to orient than the few calls left; estimates of 80k have ended at 100k.
- Source: commit 2059f76 (0.8.0)
- Superseded by: 2026-12-22 One subagent backstop and one main-context point, both 200k
- Superseded in part by: 2026-10-30 Concepts removed in 2.0 (the `Size` field)

## 2026-10-27: Subagents are told their context size

- Decision: a PostToolUse hook measures each subagent's own transcript against the slice budget and tells it to wrap
  up and return `partial` past the budget.
- Reason: a subagent cannot see its own context size, and a slice's cost grows roughly with the square of its length.
- Source: commit 372ebfa (0.7.0)

## 2026-10-25: ~100k slice ceiling

- Decision: plan every slice for at most ~100k tokens of context, with a `Size` line in every brief; split when in
  doubt.
- Reason: a slice costs about ½ × turns × final context and long contexts lose quality, while a fresh agent starts at
  only ~10-15k.
- Source: commit 3983159 (0.6.0)
- Superseded by: 2026-12-22 One subagent backstop and one main-context point, both 200k (the 100k default)
- Superseded in part by: 2026-10-30 Concepts removed in 2.0 (the `Size` line); the 100k default stays as the subagent
  budget in 2026-10-30 Hard rules only where they prevent real harm

## 2026-10-25: One item per slice

- Decision: one slice takes one item: one area of at most ~3 questions from the same sources for a researcher, one
  change, one document, one review area. Items are bundled only when they read the same files and stay under the
  ceiling.
- Reason: bundled items carry each other's reading through every turn.
- Source: commit 3983159 (0.6.0)

## 2026-10-25: Review sessions

- Decision: a contract may move code review and tests out of implementation sessions; the end report states the
  unreviewed range from the review marker.
- Reason: TODO (not recorded in the commit).
- Source: commit 3983159 (0.6.0)
- Superseded by: 2026-10-30 Concepts removed in 2.0 (review markers)

## 2026-10-23: Deferral replaces fix-in-passing

- Decision: checks, lookups, small fixes and document updates that come up mid-session go to the session file's
  Deferred list and are worked off before the end report; only what blocks the work or changes its result is done at
  once. Replaces the 0.2.0 rule that allowed fixes of up to ~10 lines outside the slice at any time.
- Reason: everything loaded mid-session is paid for again on every later turn.
- Source: commit 89e4d4d
- Superseded by: 2026-10-30 Concepts removed in 2.0 (Deferred)

## 2026-10-23: Review and fixes are separate slices

- Decision: review and fixes run as separate slices; one fix slice per branch takes all findings with `path:line`,
  under ~50k, on a cheaper model.
- Reason: merged review+fix slices cost 18-41% more than separate ones (doctor report on KamReimagined sessions
  17-25); a fix slice re-reads little, and the reviewer does not judge its own fixes.
- Source: commits 3322657 (0.5.0), 8379d73 (0.4.0)

## 2026-10-23: Next briefs in the end report

- Decision: the end report carries ready briefs for the next session's first slices; research notes are read by
  excerpt.
- Reason: orientation before the first dispatch cost ~5% of a session, and full reads of research notes were carried
  for the rest of the session.
- Source: commit 3322657 (0.5.0)

## 2026-10-21: Tests from the specification in a fresh context

- Decision: a test-writer writes tests from the specification after the implementation returns, alongside its review;
  failures that contradict the specification are reported as defects.
- Reason: tests written by the implementer tend to follow the code instead of the specification.
- Source: commit 8379d73 (0.4.0)

## 2026-10-21: Targeted reading and owned interpretation

- Decision: subagents read a whole file only up to ~200 lines, otherwise ranges or symbols; a large implementation
  whose code must first be located gets a code map first. The orchestrator turns the user's messages into requirements
  in its own words.
- Reason: everything an agent reads stays in its context and is re-sent on every turn; dictated messages carry
  transcription errors.
- Source: commit 9a02cf0 (0.3.0)
- Superseded in part by: 2026-10-30 Concepts removed in 2.0 (code maps)

## 2026-10-21: Rules are defaults

- Decision: the orchestrator rules are defaults; the orchestrator may deviate when a literal reading works against a
  correct, cheap result and logs the deviation. User decisions and the contract stay binding.
- Reason: following a rule literally can work against a correct, cheap result.
- Source: commit 9b183c2 (0.2.0)
- Superseded in part by: 2026-10-30 Hard rules only where they prevent real harm (guidance may be adapted without a
  deviation log)

## 2026-10-21: Project specifics only in the contract

- Decision: the engine is project-agnostic; paths, commands, documents and rules of a project live in its
  `.claude/project.md`.
- Reason: one engine serves every project.
- Source: commit 512548c (0.1.0)
- Superseded in part by: 2026-10-30 Project notes replace the contract (the contract's required structure)
