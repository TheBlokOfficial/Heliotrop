---
name: helio-end
description: "Close a work session or hand the work to a new one. Apply the project's document rules, update the queue and decision record, run the project's end steps, and write a handover with the resume phrase when required. Consume an unchanged incoming note and preserve competing edits. Use when the session's work is done, the user ends it or wants to continue in a new session, or at the main-context hard point."
---

# End a session

Resolve the contract and active engine area as in `heliotrop:helio-start`. Without a contract, say the engine is not
set up in this project, point to `/heliotrop:helio-init` and stop. Paths, rules and steps come from the contract; what you
write follows the rules each document has in the contract `## Documents` and `heliotrop:helio-write-doc`, whose
`## Lifecycle` gives the defaults where those rules are silent (orchestrator `## Core rules`, Documents).

Dispatch no new agents and collect the running ones first. Then judge whether the work continues (something is left
to do, the main-context hard point was reached, or the user wants to carry on in a new session) and whether the
handover note's "when to add" rule calls for a handover (step 6).

## Checklist

1. Leftovers: do the small items noted during the session (a fix that needs no user decision, a document update) and
   answer the questions that waited for the end. What remains goes to the state document's queue or the report.
2. Documents: for each mapped document the work touched, apply its rules: update it, delete finished items, keep it
   within its size limit, and apply retention by count to recurring notes. A touched document without rules is
   updated in place, without deletions or condensing, and gets a proposal of rules based on the `## Lifecycle`
   defaults. Leave all handover edits for step 6.
3. State document: update it so the next session's start (orchestrator `## Session start`, step 2) can take the first
   item of its queue, each item with its sources. When the contract maps none, use the `## State of work` section of
   the active engine area's `state.md`, updated in place; unless the contract records a declined proposal, propose a
   state document as the orchestrator `## Core rules` (Documents) say. Leave its handover section for step 6.
4. Decisions: if the contract maps a decision record, add each lasting decision (one that binds later work:
   architecture, interfaces, conventions, direction) in its format.
5. End steps: run the ones the contract `## Workflow` names; commit and push only as the contract
   (`## Workflow`, `## User decisions`) and the orchestrator `## Core rules` (The user decides) allow.
6. Handover: use the shared location selected at startup. Follow its declared lifecycle (default: work in flight,
   a trap or an open decision remains) and include the resume phrase when writing a note. Use
   `heliotrop:helio-write-doc` `templates/handover-note.md` for the default content. For an existing mapped or
   discovered note without rules, propose them as in step 2 and preserve the original.

   Immediately before changing the shared handover, repeat the startup path selection and compare its location
   and exact current file or section with the startup record, including absence. If the
   location or content changed, the selection is ambiguous or the startup record is missing, preserve the current
   contents and report the conflict. If a new handover is needed, save it under a new, unused path in the active
   engine area's `conflicts/` and report both paths for reconciliation.

   When the comparison matches, replace the shared note directly if there is a successor, or remove the consumed
   note if there is none. For the fallback, update only the `## Handover` section in the latest `state.md`, adding it
   only when needed and emptying it when consumed. Preserve every other section. Keep edits guarded by the
   comparison and treat a failed guard as a conflict.

## Report

Short: done; decisions taken without the user; open; suggested next. Give the state document's content (where things
stand, the first queue item), not only its path, and list the changes made to the contract in this session.

When the work continues, add how to resume: start a new conversation (or `/clear`) and type `/helio-start` followed
by the handover's resume phrase, or `/helio-start` alone when there is no handover; the new session takes the queue's
first item. Whenever a handover was written, give its path.

With no new handover and no preserved note, the next session starts from the queue.
