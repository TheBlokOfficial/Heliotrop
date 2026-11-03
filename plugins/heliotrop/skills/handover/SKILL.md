---
name: handover
description: Hand work over to a fresh session. Does everything `end` does, records the state and next steps where the contract maps handover notes (else in the engine's own state file), and tells the user how to resume. Use at the main-context hard point, when the user wants to continue in a new session, or when a new topic moves to its own session.
---

# Hand over

Without a contract, say so and point to `/heliotrop:init`, as `end` does.

## Two uses

- The work continues in a new session (the main-context hard point, or the user's choice). Dispatch no new agents;
  collect the running ones and take their results first.
- A new topic moves to its own session. Note it for the next session (in the handover note or the state of work) and
  keep the current focus.

## Steps

1. Do everything the `heliotrop:end` skill does.
2. Write the handover: where the contract maps handover notes, a new note there in their format; otherwise into the
   `## Handover` section of `.claude/heliotrop/state.md`, replacing the previous one and leaving the other sections
   (the `## State of work` that `end` keeps) as they are. With no form of the project's own,
   `write-doc/templates/handover-note.md` is an example. Skip it only when nothing is left to continue.
3. Tell the user, in a few lines: what is done, what is left (the state and the next step, not only a path), and how
   to resume: start a new conversation (or `/clear`) and ask to continue the topic; the new session reads the contract,
   the state of work and the handover's next steps. Give the handover's path, list the changes made to the contract in
   this session, and answer the deferred side questions or list the unanswered ones as open.
