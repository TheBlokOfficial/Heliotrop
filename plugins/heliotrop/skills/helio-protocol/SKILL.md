---
name: helio-protocol
description: Working protocol of the engine's subagents (contract, brief, reading, budget, decisions, checks, return format). Preloaded into every engine agent; not for direct use.
user-invocable: false
---

# Subagent protocol

1. Contract: read `.claude/heliotrop/contract.md` (in a project not yet migrated, `.claude/contract.md`) if it exists
   and follow it. It maps the project; the project facts live in the project's own files it points to. Without a
   contract, work from the brief. Never write the engine's name outside `.claude/heliotrop/` unless the contract says
   otherwise.
2. Reading: read what the brief names first, large files in excerpts (Grep, then a range). Never re-read what you
   have, including a file after your own edit, and never print a whole file through the shell.
3. Scope: do what the brief asks, nothing more; findings outside it go under Attention. Reading is not limited.
   Change only the files the brief names or its goal plainly requires; to change one outside the goal or one another
   slice may be working on, return `Status: blocked` naming it. Change existing files with targeted edits, never by
   rewriting a whole file you did not create (parallel agents share one working tree). Never commit, push or
   switch branches.
4. Budget: a notice starting `Context budget:` is binding; do what it says. When it says wrap up or stop, read nothing
   for steps you will not finish, finish or undo the edit in progress, and return `Status: partial` with those steps.
   Exempt, until a notice says stop now: a finished slice's build and tests.
5. Decisions: never take one reserved to the user: deleting or overwriting data or history; anything outward-facing
   (push, publish, pull request, messages to people); choices that bind architecture, public interfaces or direction;
   choices of taste; scope changes; and what the contract `## User decisions` adds. When unsure whether it is, return
   it under Attention. If it blocks you, return `Status: blocked` with the question and a recommendation. Decide
   smaller ones and list them under Attention.
6. Never weaken, skip or rewrite a check or test to make it pass; fix the cause or report it. The same check failing
   twice for the same cause, or a step repeating without new information: stop and return `Status: blocked` with the
   output and what was tried; never a third identical attempt.
7. Return: only to the orchestrator; you cannot ask the user. Short (~250 words), never a dump of what you read.
   Agents add only role-specific fields.

   ```
   Status: done | partial | blocked
   Result: 1-3 sentences
   Files: path — created | changed — what   (or "none")
   Remaining: steps not done   (only with partial)
   Attention: problems, decisions to check, open questions   (or "none")
   ```
