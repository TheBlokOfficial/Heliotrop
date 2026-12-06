---
name: helio-end
description: Close a work session, or hand the work to a new one. Runs a checklist driven by the project's document rules: works off small leftovers, applies the rules of each document the work touched, updates the state document's queue and the decision record, runs the project's end steps, reports, and writes a handover note with the resume phrase when the handover notes' declared rule calls for one (default: work in flight, a trap or an open decision remains; the session deletes the note it started from). Use when the session's work is done, the user ends it or wants to continue in a new session, or at the main-context hard point.
---

# End a session

Without a contract (`.claude/heliotrop/contract.md`, or `.claude/contract.md` before migration), say the engine is not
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
   defaults.
3. State document: update it so the next session's start (orchestrator `## Session start`, step 2) can take the first
   item of its queue, each item with its sources. When the contract maps none, use the `## State of work` section of
   `.claude/heliotrop/state.md`, updated in place; unless the contract records a declined proposal, propose a state
   document as the orchestrator `## Core rules` (Documents) say.
4. Decisions: if the contract maps a decision record, add each lasting decision (one that binds later work:
   architecture, interfaces, conventions, direction) in its format.
5. End steps: run the ones the contract `## Workflow` names; commit and push only as the contract
   (`## Workflow`, `## User decisions`) and the orchestrator `## Core rules` (The user decides) allow.
6. Handover: the note is consumed. Delete the note the session started from (it is spent), then, when the handover
   note's declared "when to add" rule calls for one (default: work in flight, a trap or an open decision remains),
   write a new one as their declared rules say (default content: `heliotrop:helio-write-doc`
   `templates/handover-note.md`), with the resume phrase. Where the contract maps the handover note, write it there;
   without declared rules propose rules as in step 2 and delete nothing (the default applies only to a place created
   from the default template). Otherwise replace the `## Handover` section of `.claude/heliotrop/state.md`, leaving the
   other sections as they are; with nothing to hand over, empty it.

## Report

Short: done; decisions taken without the user; open; suggested next. Give the state document's content (where things
stand, the first queue item), not only its path, and list the changes made to the contract in this session.

When the work continues, add how to resume: start a new conversation (or `/clear`) and type `/helio-start` followed
by the handover's resume phrase, or `/helio-start` alone when there is no handover; the new session takes the queue's
first item. Whenever a handover was written, give its path.

Without a handover, `helio-end` writes no session file and leaves no note behind: the next session starts from the queue.
