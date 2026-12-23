# Project contract

## Project
<!-- Map of the project, pointers only: where the project's own documents (conventions, rules, glossary, what never to touch), the code and its entry points are. -->

## Language
<!-- Conversation language; where the project states the language of its documents, code and commits, if it does. -->

## Workflow
<!-- How review, tests, verification and commits run here. Optional: how a session starts or ends, here or in a document named here: a whole sequence replaces the engine's default steps, single extra steps are added to them. -->

## Checks
<!-- Check commands; optional line "on-edit: <command> {file}" at the start of a line runs after supported file edits only when the owner has locally trusted the exact command for this project. The contract does not grant trust. -->

## Documents
<!-- The documents the engine works through (state of work with its queue, decisions, handover notes, others), one entry each: "- <document>: <path or outside location>; purpose: <...>; template: <path, or default>; add: <when>; change: <optional: what may be edited and by whom, what is frozen>; remove: <when>; limit: <size>". A template named here is binding. "read-only" instead of rules where the engine only reads. A declined proposal: the document and the date. Missing rules: the engine proposes rules from the heliotrop:helio-write-doc defaults; until the user decides, it updates the document in place without deleting or condensing. -->

## User decisions
<!-- Which decisions are the user's; where this is silent, the engine asks when a decision is risky or irreversible. -->

## Overrides
<!-- Only values that differ from the defaults, each at the start of a line: "context-budget: <tokens>" (subagent backstop, default 200k; notes come at 50 % and 75 % of it) or per model "context-budget: opus 250k, sonnet 150k" (a bare value covers other models), "main-context: <tokens>" (where an unattended session closes, default 200k; in "<a> / <b>" the second counts), or "agent-model: default sonnet, reviewer opus" (the model of each engine agent; default covers those not named). An invalid line is ignored with a warning. -->

## Notes
<!-- Free; anything else the engine should know. -->
