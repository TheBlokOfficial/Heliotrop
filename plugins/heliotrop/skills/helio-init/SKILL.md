---
name: helio-init
description: Set the engine up in a project, migrate an earlier setup (4.x, 3.x, 2.x, 1.x) or review the existing one. Surveys what exists, asks only what the survey cannot show and writes the workflow contract (.heliotrop/contract.md); in an empty directory, talks through the start of the project. Use only when the user asks to set up, migrate or review the engine's setup; a missing contract alone is no reason to run it.
---

# Set up and orient

Orient in the project the way a new colleague would: look first, then talk. You plan and ask; the reading runs in one
`heliotrop:researcher` slice. The engine's files go in `.heliotrop/`; the project's files change only where the
user approves (orchestrator `## Core rules`, Documents). Existing project instructions can be referenced from the
contract; setup requires no edits to them. Write after the user approves the draft.

## Survey

Brief the researcher on: what the project is; where its code and documents are, one line per document (path,
purpose, format or template, how it grows and is pruned, size); existing conventions and agent configuration; the languages in use;
duplicates, contradictions and stale information in the documents; earlier setups (see Migration) and every mention of
the engine outside its current project area. For a software project also: build, test and lint commands, CI, and git (a
repository, a remote, GitHub with `gh auth status` ok).

## An empty or new project

An empty or near-empty directory has nothing to survey: talk instead. Ask what we are building, for whom, what the
first result is and the stack, then help start the project (its first files; for software, a git repository after a
yes). The contract follows from the answers.

## Conversation

Tell the user briefly what the survey found, then ask only what it cannot show, all in one message, each question with
a recommendation and a one-line reason; "defaults OK" is a valid answer. Topics: tests, review and commits (who, when,
push); the conversation language; which decisions are the user's (without an entry, the orchestrator asks when a decision is risky or irreversible); preferences for work with the
engine. For a software project, each missing git piece gets one line on what it gives (history and undo; backup and
sharing) and a question; create it only after a yes.

List what is objectively wrong in the existing documents (duplicates, contradictions, stale information) and offer
help; never restructure them.

## The contract

Draft `.heliotrop/contract.md` from `contract-template.md` (this skill's directory), keeping its headings, order
and comments. `## Project` and `## Documents` point to the project's own documents and code; facts stay where they are
(the placement test in the orchestrator `## Core rules`, Documents). Fill only what is not a default and
cannot be seen in the repository; never write default values; `## Overrides` only for real deviations.

Each document the engine will write to gets an entry with its rules in the form the template's `## Documents` comment
gives: propose them from what the survey shows, else from the defaults of `heliotrop:helio-write-doc` (`## Lifecycle` and the
comment at the top of each template);
the project's own templates win. When the project has no state document or no place for handover notes, propose them
from the defaults (`templates/state.md`, `templates/handover-note.md`) as the orchestrator `## Core rules` (Documents) say.
Map any shared handover file explicitly in `## Documents` so both hosts find it. Use project-relative plain paths
and declaring-file-relative Markdown links. Honor explicit bases and preserve legacy mappings in migration.
Distinguish a directory for handover notes from the shared note itself. With no file selected, use the
`## Handover` section in the active engine area's `state.md` at session start and end.
An existing contract: review it against the survey, propose rules for mapped documents that lack them, and propose
changes; never overwrite it without approval.

## Migration

- 4.x (`.claude/heliotrop/contract.md`): migrate the entire `.claude/heliotrop/` tree to `.heliotrop/`, including
  state, handover, returns and any other files. Resolve links from their declaring files before planning the move.
  Update paths that change, including relative links out of the tree and affected references in approved project
  documents. Preserve paths whose targets remain valid from their new location. Survey both trees and references
  before editing. If `.heliotrop/` already exists, or conflicts, links or concurrent writes make the move unsafe,
  leave both trees in place and report what needs resolution. Complete edits inside the old tree first and recheck
  the preconditions. Move the entire directory last, with the destination still absent and with no merging or
  overwriting. Verify moved content and references.
- 3.x (`.claude/contract.md`, a block between `<!-- engine:begin -->` and `<!-- engine:end -->` in CLAUDE.md): move
  the contract to `.heliotrop/contract.md`, its headings kept, and map the existing documents with proposed rules.
  Check for legacy state already in `.claude/heliotrop/` and include it in the migration plan. Report every
  mention of the engine outside `.heliotrop/`. Remove the CLAUDE.md block only after the user approves: what the
  project needs without the engine stays in CLAUDE.md as its own text; the conversation language goes to the contract;
  the engine-boundary paragraph and the markers go. For each document born under 3.x (the roadmap, the handover notes),
  ask whether it stays as the project's own, cleaned of the engine's name, or moves into `.heliotrop/`.
- 2.x project notes (`.claude/project.md`) or a 1.x contract (`.claude/project.md` with key lines such as
  `context-budget:`, a `## Pipeline` or `## Definition of done` heading): project facts, conventions and always/never
  rules go to the project's own files (such as CLAUDE.md) unless they already state them; the conversation language,
  workflow, checks (including `on-edit:`), documents, user decisions and overrides (`context-budget:`,
  `main-context:`, `agent-model:`) go to the contract. Drop 1.x sections the contract does not have, and default values.

## Writing

After the user approves the draft: the approved project changes and new documents first (a `heliotrop:doc-writer`
slice per document), the contract last. For a move, finish editing the contract at its old path before moving.
Preserve any existing destination files. Then propose removing any remaining replaced setup files
(`.claude/contract.md`, `.claude/project.md`); delete them only after approval. Tell the owner any new or changed
`on-edit:` command requires local trust before it runs. The engine never grants that approval.

## Finish

A short plain summary: what was set up and where; the preferences recorded in the contract, read back; the user's part
(approve decisions and commits, keep the contract current); and when it acts: the hooks read the contract on every
call, so they act at once; the orchestrator rules and the contract reach the context from the next session.
