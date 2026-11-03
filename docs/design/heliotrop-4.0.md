# Heliotrop 4.0: the engine stays out of the project

## Why

3.x leaked into user projects. It wrote a marked block into the root CLAUDE.md, proposed a standard document set
(`docs/roadmap.md`, `docs/sessions/`), imposed templates and section structures on project documents, and a hard rule
("Engine structures") required a status document and handover notes in the engine's format. The project came to
depend on the engine's conventions. 4.0 keeps the engine's frame but moves it into the engine's own directory.

## Principle

The engine imposes the quality of the craft, not its kind. The project does not know the engine exists.

## Model

1. **Boundary.** Everything engine-owned lives in `.claude/heliotrop/`: `contract.md`, and other engine files only when
   needed. The engine owns that directory (format, templates, upkeep); the user may look but is not expected to.
   Nothing outside it mentions the engine or depends on it: no CLAUDE.md block, no README section, no engine-format
   documents. The engine directory may reference the project, never the reverse. Claude Code's own configuration
   (`.claude/settings.json`: plugin enablement, permissions) is tool configuration, not a leak. The whole directory is
   committed; volatile state stays outside it (the OS temp directory, as before).
2. **Uninstall test.** After deleting `.claude/heliotrop/`, nothing outside it mentions the engine, nothing breaks, and
   every project document is correct as of its last update.
3. **Project documents stay in the project.** Roadmap, backlog, session notes, ADRs, decision logs, conventions,
   glossary, coding rules, "never touch X" live in the project, in its own locations and formats. The contract maps
   them: where each lives, what it is for, its format, and where the code is when that is not obvious. An entry may
   point outside files (issue tracker, wiki) and may mark a document read-only for the engine.
4. **Placement test** for every recorded fact:
   - true and needed without the engine: the project; the contract only points to it;
   - meaningful only to work with the engine: the contract (preferences such as "more tests for X", reserved user
     decisions, models, budgets, the on-edit command, conversation language, a declined-document record);
   - derivable from the repository: not recorded.

   The contract holds pointers and engine-only preferences, never copies of project facts.
5. **Quality, not kind.** Documents the engine works through are current, true, free of duplication, understandable
   without the conversation, and updated after the work. The engine requires no document type, set, location, template
   or section structure. It applies the quality rules to what it writes, reports problems it finds in what it reads
   (init may list duplicates, contradictions and stale information and offer help), and never restructures unasked.
   Where a project's format conflicts with a quality rule, the project's format wins and the engine says so. The
   write-doc templates are optional examples for a new document when the project has no form of its own.
6. **Missing documents.** When the project lacks something the work needs (for example a place for the state of work
   between sessions), the engine proposes it once and the user decides. Accepted: created in the project, in a form
   that fits it, without the engine's name, and mapped in the contract. Declined: recorded in the contract with the
   date; the engine keeps that state in its own directory (`.claude/heliotrop/state.md`) so end and handover still
   work. It proposes again only after a major change of the project or when asked.
7. **Visibility.** A preference recorded in the contract is read back to the user. End and handover reports list
   contract changes and give the content (state, next step), not only a path.
8. **Subagents** learn the contract path from the protocol skill, preloaded into every engine agent. No CLAUDE.md
   channel, no SubagentStart hook. The protocol carries its own short user-decides list, aligned with the orchestrator's,
   because subagents never see the orchestrator rules.
9. **No contract.** The engine stays silent at session start. End and handover without a contract point to
   `/heliotrop:init`. Init runs on a setup intent only. In an empty or near-empty directory it becomes a conversation
   (what are we building, for whom, the first result, the stack) and helps start the project.
10. **Contract skeleton.** Adds `## Project` (map: pointers to documents, code, conventions) and `## Language`
    (conversation language) to Workflow, Checks, Documents, User decisions, Overrides and Notes. Parsed keys
    (`context-budget:`, `main-context:`, `on-edit:`) are unchanged. Session start warns about a number line that is
    present but invalid. Whether mapped paths exist is checked by the orchestrator at session start, not by a hook,
    since entries may point outside files.

## Migration from 3.x

- Hooks read `.claude/heliotrop/contract.md`, else `.claude/contract.md`; with the old path, session start adds a line
  asking to run `/heliotrop:init` to migrate. 3.x projects keep working until migrated.
- Init moves the contract (headings kept), maps existing documents, searches for the engine's name outside its
  directory, removes the CLAUDE.md block only with the user's approval, and for each 3.x-born document (roadmap,
  session notes) asks whether it stays as the project's (cleaned of the engine's name) or moves into the engine
  directory. 2.x and 1.x migration paths stay.

## Other changes

- Init, end and handover are rewritten as headed soft guidance in the orchestrator's style; duplicated rules are
  replaced by references to the orchestrator's headings.
- Agents and templates lose software-only and git-only assumptions (git diff, public headers, licence comparison,
  "written before implementation", a mandatory branch line).
- post-edit passes the edited file's path through an environment variable instead of shell interpolation and has a
  timeout below the hook's.
