---
name: end
description: Close a work session. Works off small leftover items, updates the state of work and the decision record where the contract maps them, runs the project's end steps and gives a short report. Use when the session's work is done or the user ends the session.
---

# End a session

Without a contract (`.claude/heliotrop/contract.md`, or `.claude/contract.md` before migration), say the engine is not
set up in this project, point to `/heliotrop:init` and stop. Paths, formats and steps come from the contract; what
you write follows the orchestrator `## Hard rules` (Quality, not kind) and `heliotrop:write-doc`.

## Leftovers

Do the small items noted during the session (a fix that needs no user decision and touches no file an agent is
writing, a document update) and answer the deferred side questions. What remains goes to the report and the state of
work.

## State of work

Record what this session finished and what is next in the document the contract maps for it, or in
`.claude/heliotrop/state.md` when the contract records that the user declined one. Finished detail leaves it for the
places the project keeps for it (changelog, decision record, handover notes), so it stays short. When neither exists,
propose one as the orchestrator `**Documents**` says and use `.claude/heliotrop/state.md` until the user decides.
In that file, `end` updates the `## State of work` section in place and leaves `## Handover` to `heliotrop:handover`.

## Decisions

If the contract maps a decision record, add each lasting decision (one that binds later work: architecture,
interfaces, conventions, direction) in its format.

## End steps

Run the ones the contract `## Workflow` names; commit and push only as the orchestrator says (`**Delegation**`,
`## Hard rules`).

## Report

Short: done; decisions taken without the user; open; suggested next. Give the state of work's content (where things
stand, the next step), not only its path, and list the changes made to the contract in this session.

`end` writes no session file.
