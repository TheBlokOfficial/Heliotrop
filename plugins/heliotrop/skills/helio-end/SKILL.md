---
name: helio-end
description: "Close a work session or hand the work to a new one. Carry out the session end the project defines, else the default steps: apply the documents' rules, update the queue and decision record, and write a handover with the resume phrase when required. Use when the session's work is done, the user ends it or wants to continue in a new session, or when the main-context point is reached while the user is away."
---

# End a session

Resolve the contract and active engine area as in `heliotrop:helio-start`. Without a contract, say the engine is not
set up in this project, point to `/heliotrop:helio-init` and stop. What you write follows the rules each document has in
the contract `## Documents` and `heliotrop:helio-write-doc`.

Whoever defines the steps, these hold:

- Start no new work and collect the running agents. An agent may still be sent for a closing step.
- Leave a state from which the next session can take its first queue item.
- Never overwrite or delete a handover note this session did not work from (Handover, below).
- Commit and push only as the contract and the orchestrator `## Core rules` (The user decides) allow.
- Finish with the report.

If the contract, or a document it points to, defines the session end as a whole, carry out those steps instead of the
checklist. Single extra steps are added to it (step 5).

## Checklist

1. Leftovers: do the small items noted during the session and answer the questions that waited for the end. What
   remains goes to the queue or the report.
2. Documents: apply its rules to each mapped document the work touched. One without rules is updated in place, without
   deleting or condensing, and gets a proposal of rules from the `heliotrop:helio-write-doc` defaults.
3. State document: update it, each queue item with its sources. When the contract maps none, use the `## State of work`
   section of the active engine area's `state.md` and, unless the contract records a declined proposal, propose one.
4. Decisions: if the contract maps a decision record, add each lasting decision (one that binds later work) in its
   format.
5. End steps: run the ones the contract, or a document it points to, adds.
6. Handover, as below.

## Handover

The default is no note. Ask: would the next session, starting from the queue and the project's documents alone, go wrong
or repeat work? Only what makes the answer yes goes in. First move what lasts to its place: a trap that will still hold
later to the project's documents, a decision to its record, the next work to the queue. When something remains, write a
note with the resume phrase, from `heliotrop:helio-write-doc` `templates/handover-note.md` unless the project has its own form. It goes to
the file the contract maps, else where this session found the handover, else to the `## Handover` section of the active
engine area's `state.md`; there, change only that section.

Reread the handover just before you change it. Your note replaces the one this session worked from; with nothing to hand
over, remove that one. Leave every other note, including one changed since you read it, and add yours below it: the next
session start reads them all. If you no longer have the text you worked from, judge by topic: a note about the work this
session did is yours to replace.

## Report

Short: done; decisions taken without the user; open; suggested next. Give the state document's content (where things
stand, the first queue item), not only its path, and list the changes made to the contract in this session.

When something is left to do, add how to resume: start a new conversation (or `/clear`) and type `/helio-start` followed
by the handover's resume phrase, or `/helio-start` alone when there is no handover; the new session then starts from the
queue. Whenever a handover was written, give its path.
