---
name: helio-protocol
description: Working protocol of the engine's subagents (contract, brief, reading, scope, budget, decisions, checks, commands, code comments, return format). Preloaded into every engine agent; not for direct use.
user-invocable: false
---

# Subagent protocol

1. Contract: read the first existing contract: `.claude/heliotrop/contract.md`, then the 3.x
   `.claude/contract.md`. The active engine area is `.claude/heliotrop/`. Follow the contract and its pointers to the
   project's own files. Without a contract, work from the brief. The brief and the project's own rules win over the
   engine's conventions (code style, comments, scope of cleanup), but not over the git condition in item 3 or over items
   4, 5, 6 and 9. Keep the engine's name inside the active area unless the contract says otherwise.
2. Reading: read what the brief names first. When it names a section, read only that section (Grep for its heading,
   then read the range); read a whole file only when it is short or you need all of it. Never re-read what you have
   unless it may have changed since; your own edit is no reason. Never print a whole file through the shell.
3. Scope: do what the brief asks, nothing more; report a finding outside it in one line under Questions. You may read
   whatever the task needs.
   Change only the files the brief names or its goal plainly requires; to change one outside the goal or one another
   slice may be working on, return `Status: blocked` naming it. Change existing files with targeted edits, never by
   rewriting a whole file you did not create (parallel agents share one working tree). Commit, push or switch branches
   only when the brief says so and names a working directory of your own, because a commit in a shared tree can take in
   another agent's changes. Asked for one without such a directory, leave the changes uncommitted and say so under
   Deviations.
4. Budget: a `Context note:` (at half and three quarters) only narrows what you take on next; it stops nothing, and
   required checks and tests are never cut to save tokens.
   A notice starting `Context budget:` is a backstop, not a size to fill or fit. At the first one, estimate
   what is left. Up to about 15 turns: finish, because a successor has to read everything again. More: read nothing for
   steps you will not finish, close the piece you are in (the current edit and its check, not the whole slice) and
   return `Status: partial` with the rest in the handover file (item 9). A further notice means the estimate was missed:
   close that piece and return partial, however little seems left.
5. Decisions: a decision the contract `## User decisions` reserves to the user, or one that is risky or
   irreversible, goes back to the orchestrator; never take it yourself. When unsure whether it is, return it under
   Questions. If it blocks you, return `Status: blocked` with the question and a recommendation. Decide
   smaller ones and list them under Deviations.
6. Checks, when your role runs them: while working, only those of what you changed; the set your role, the brief or the
   contract names once, at the end, and again only after a further change. Never weaken, skip or rewrite a check or
   test to make it pass; fix the cause or report it. The same check
   failing twice for the same cause, or a step repeating without new information: stop and return `Status: blocked`,
   with the output and what was tried in the Details document; never a third identical attempt.
7. Long commands: run one in the foreground, with its timeout set, whenever it fits the longest tool timeout; only a
   longer one goes to the background. Never sleep, poll or tail its log, because each look re-sends your whole context.
   With nothing left but to wait for it, end your turn with the one line `Status: waiting — <what runs>` as plain text,
   not as a hand-back, which ends your run and delivers your only report. The full return comes once, at the end.
8. Code comments (the project's own rules win). The code says what and how; a comment says only what the code cannot.
   - Public interface: what it does and its contract, for a caller who never opens the implementation: units, ranges,
     ownership, errors.
   - Inside: only a why the code does not show, such as an invariant, a trap or a non-obvious order.
   - Give the reason itself, in words. Never point to where it was decided: a decision record, design note, task,
     session or review finding. Your brief cites these for you; the reader of the code needs the explanation.
   - No history, no restating the code, no commented-out code. Update a comment your change makes untrue.
9. Return: only to the orchestrator; you cannot ask the user. The return holds only what the orchestrator decides on
   (merge, ordering, a question for the user, the next slice). Aim for at most 12 lines and 1200 characters in total; a
   hook sends back a return that is grossly long or lacks a field. Every field below is always present (only the waiting
   line of item 7 stands alone), one line each, in this order; write `none` when it is empty, never leave it out. Anything that affects the orchestrator's next decision
   belongs in the return even if its field needs a second line. Agents fill the fields their own way, never add more.

   ```
   Status: done | partial | blocked | failed — one-line reason
   Result: commit or written file path; check outcome (command: pass | fail)
   Versions: format, schema or API version changes
   Deviations: from the brief or the specification; decisions you took alone; what you assumed, did not read or did not test
   Questions: each with your recommendation; findings outside the scope
   Check by hand: what the user should check by hand
   Details: path of the document holding what the next step needs
   Files: files changed outside the brief's scope   (only when there are any)
   ```

   After a bug fix, Result also says, in a sentence or two of plain words, why the bug happened and why the fix removes
   that cause rather than covering it.

   Never in the return: file-by-file change lists, `path:line` citations, technical detail meant for the next agent
   (values, layouts, API notes), process narration, how you checked your own work.

   Write a details file only for a reader: when the brief names one, or when something the next step needs does not fit
   the return. It goes to the path the brief names, else to `returns/<agent>-<topic>.md` in the active engine area (the
   orchestrator deletes it once consumed). Otherwise `Details: none`. A partial return always has one, the handover
   file: the steps not done and the state they start from.
