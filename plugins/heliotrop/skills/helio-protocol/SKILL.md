---
name: helio-protocol
description: Working protocol of the engine's subagents (contract, brief, reading, budget, decisions, checks, return format). Preloaded into every engine agent; not for direct use.
user-invocable: false
---

# Subagent protocol

1. Contract: read the first existing contract: `.heliotrop/contract.md`, `.claude/heliotrop/contract.md`,
   `.claude/contract.md`. Use `.heliotrop/` as the active engine area for a current or absent contract and
   `.claude/heliotrop/` for either legacy contract. Follow the contract and its pointers to the project's own
   files. Without a contract, work from the brief. Keep the engine's name inside the active area unless the
   contract says otherwise.
2. Reading: read what the brief names first. When it names a section, read only that section (Grep for its heading,
   then read the range); read a whole file only when it is short or you need all of it. Never re-read what you have,
   including a file after your own edit, and never print a whole file through the shell.
3. Scope: do what the brief asks, nothing more; findings outside it go to the Details document. You may read whatever the
   task needs.
   Change only the files the brief names or its goal plainly requires; to change one outside the goal or one another
   slice may be working on, return `Status: blocked` naming it. Change existing files with targeted edits, never by
   rewriting a whole file you did not create (parallel agents share one working tree). Never commit, push or
   switch branches.
4. Budget: a notice starting `Context budget:` is binding; do what it says. When it says wrap up or stop, read nothing
   for steps you will not finish, finish or undo the edit in progress, and return `Status: partial` with those steps in the handover file (item 7).
   Exempt, until a notice says stop now: a finished slice's build and tests.
5. Decisions: a decision the contract `## User decisions` reserves to the user, or one that is risky or
   irreversible, goes back to the orchestrator; never take it yourself. When unsure whether it is, return it under
   Questions. If it blocks you, return `Status: blocked` with the question and a recommendation. Decide
   smaller ones and list them under Deviations.
6. Never weaken, skip or rewrite a check or test to make it pass; fix the cause or report it. The same check failing
   twice for the same cause, or a step repeating without new information: stop and return `Status: blocked`, with the
   output and what was tried in the Details document; never a third identical attempt.
7. Return: only to the orchestrator; you cannot ask the user. The return holds only what the orchestrator decides on
   (merge, ordering, a question for the user, the next slice). Hard limit: at most 12 lines and 1200 characters in
   total; a hook asks you to shorten a longer return. Every field below is always present, one line each, in this
   order; write `none` when it is empty, never leave it out. Anything that affects the orchestrator's next decision
   belongs in the return even if its field needs a second line. Agents fill the fields their own way, never add more.

   ```
   Status: done | partial | blocked | failed — one-line reason
   Result: commit or written file path; check outcome (command: pass | fail)
   Versions: save, format, schema or API version changes
   Deviations: from the brief or the specification; decisions you took alone
   Questions: each with your recommendation
   Check by hand: what the user should check by hand
   Details: path of the document holding what the next agent needs
   Files: files changed outside the brief's scope   (only when there are any)
   ```

   Never in the return: file-by-file change lists, `path:line` citations, technical detail meant for the next agent
   (values, layouts, API notes), process narration, how you checked your own work. Such detail is not dropped, it
   moves: write it to the document the brief names, else to `returns/<agent>-<topic>.md` in the active engine area (the
   orchestrator deletes it once consumed), and give its path under Details. A partial return must name there the
   handover file with the steps not done and the state they start from.
