# Project contract

## Project
<!-- Map of the project, pointers only: where the project's own documents (conventions, rules, glossary, what never to touch), the code and its entry points are. -->

## Language
<!-- Conversation language; where the project states the language of its documents, code and commits, if it does. -->

## Workflow
<!-- How review, tests, verification and commits run here. -->

## Checks
<!-- Check commands; optional line "on-edit: <command> {file}" at the start of a line runs after supported file edits only when the owner has locally trusted the exact command for this project. The contract does not grant trust. -->

## Documents
<!-- The documents the engine works through (state of work with its queue, decisions, handover notes, others), one entry each: "- <document>: <path or outside location>; purpose: <...>; template: <path, or default>; add: <when>; remove: <when>; limit: <size>". "read-only" instead of rules where the engine only reads. A declined proposal: the document and the date. Missing rules: the engine proposes rules from the heliotrop:helio-write-doc defaults; until the user decides, it updates the document in place without deleting or condensing. -->

## User decisions
<!-- Which decisions are the user's; where this is silent, the engine asks when a decision is risky or irreversible. -->

## Overrides
<!-- Only values that differ from the defaults, each at the start of a line: "context-budget: <tokens>" or per model "context-budget: opus 150k, sonnet 100k" (a bare value covers other models), "main-context: <notice> / <hard>", or "agent-model: researcher sonnet, verifier sonnet, default opus" (the model of an engine agent called without one; default covers the others). An invalid line is ignored with a warning. -->

## Notes
<!-- Free; anything else the engine should know. -->
