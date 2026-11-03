---
name: write-doc
description: Rules for the documents the engine writes or updates (intent over wording, one fact in one place, concise, the project's own format) and optional example templates for a new document. Load before writing or editing a document yourself; preloaded into doc-writer.
---

# Writing documents

Applies to what the engine writes or updates: project documents, agent instructions, handover notes, the contract.

1. Intent over wording. The user's words are intent, not text to record. Write the rule or fact that follows from them
   in your own words: no quotes, no story of the conversation. The text never names the user or the conversation as
   its source ("the user wants", "as agreed").
2. One fact in one place. Link instead of copying; changing a rule means editing its one place, and the new rule
   replaces the old one.
3. Be concrete: say what to do and when. Use a number only where it matters.
4. Concise: short lists and tables over prose, no filler.
5. No invented facts: use only the sources you were given and mark gaps as `TODO`.
6. An existing document keeps its format and structure; never restructure it unasked. Where its format conflicts with
   a rule here, the format wins; say so.
7. Templates in `templates/` of this skill (`roadmap`, `decisions`, `handover-note`, `adr`, `spec`, `changelog`) are
   optional examples for a new document when the project has no form of its own; a project's own template, or its
   nearest similar document, wins. Document paths come from the contract.
8. Text written outside `.claude/heliotrop/` never names the engine or its skills, unless the contract says otherwise.

## Language

- The contract `## Language` gives the conversation language and points to the project's language rule when it has
  one. Without a rule, a document follows the language of the project's documents; in a project with none, the
  conversation language.
- Template headings are translated into the document's language.
- Identifiers, paths and commands stay as they are.
