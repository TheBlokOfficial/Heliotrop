---
name: end
description: Close a work session, or hand the work to a new one. Works off small leftovers, updates the state of work and the decision record where the contract maps them, runs the project's end steps, reports, and when work continues writes a handover note and says how to resume. Use when the session's work is done, the user ends it or wants to continue in a new session, or at the main-context hard point.
---

# End a session

Without a contract (`.claude/heliotrop/contract.md`, or `.claude/contract.md` before migration), say the engine is not
set up in this project, point to `/heliotrop:init` and stop. Paths, formats and steps come from the contract; what
you write follows the orchestrator `## Core rules` (Quality, not kind) and `heliotrop:write-doc`.

Dispatch no new agents and collect the running ones first. Then judge whether the work continues: something is left
to do, the main-context hard point was reached, or the user wants to carry on in a new session. If it does, the parts
marked "when the work continues" apply.

## Leftovers

Do the small items noted during the session (a fix that needs no user decision, a document update) and answer the
questions that waited for the end. What remains goes to the report and the state of
work.

## State of work

Record what this session finished and what is next in the document the contract maps for it, or in
`.claude/heliotrop/state.md` when the contract records that the user declined one. Finished detail leaves it for the
places the project keeps for it (changelog, decision record, handover notes), so it stays short. When neither exists,
propose one as the orchestrator `**Documents**` says and use `.claude/heliotrop/state.md` until the user decides.
In that file, the `## State of work` section is updated in place.

## Decisions

If the contract maps a decision record, add each lasting decision (one that binds later work: architecture,
interfaces, conventions, direction) in its format.

## End steps

Run the ones the contract `## Workflow` names; commit and push only as the orchestrator says (`**Delegation**`,
`## Core rules`).

## Handover (when the work continues)

Where the contract maps handover notes, write a new note there in their format; otherwise replace the `## Handover`
section of `.claude/heliotrop/state.md`, leaving the other sections as they are. With no form of the project's own,
`write-doc/templates/handover-note.md` is an example.

## Report

Short: done; decisions taken without the user; open; suggested next. Give the state of work's content (where things
stand, the next step), not only its path, and list the changes made to the contract in this session.

When the work continues, add how to resume: start a new conversation (or `/clear`) and ask to continue the topic; the
new session reads the contract, the state of work and the handover's next steps. Give the handover's path.

Without a handover, `end` writes no session file.
