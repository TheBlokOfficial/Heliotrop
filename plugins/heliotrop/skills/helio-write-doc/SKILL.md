---
name: helio-write-doc
description: Rules for the documents the engine writes or updates (intent over wording, one fact in one place, concise, the project's own format), document rules and lifecycle, and default templates for a new document. Load before writing or editing a document yourself; preloaded into doc-writer.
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
7. Templates in `templates/` of this skill (`state`, `handover-note`, `decisions`, `adr`, `spec`, `changelog`) are
   defaults for a new document when the project has no form of its own; a project's own template, or its nearest
   similar document, wins. Document paths come from the contract.
8. Text written outside the active engine area never names the engine or its skills, unless the contract says otherwise.

## Document rules

Orchestrator `## Core rules` (Documents) says which rules a document has and who decides them. A document
type's default rules are the comment at the top of its template here.

## Lifecycle

What to propose where the document's rules are silent. They apply without a decision only to documents created from
this skill's default templates.

- Size limit: the template's limit, else propose one. A document stays within it. When an edit would exceed it,
  condense or remove finished content instead of growing.
- Finished items are deleted, not kept as "Done" lists; the repository history and the decision register keep them.
- The handover is one shared note, with a `## Handover` section in the active area's `state.md` as fallback.
  At close, consume the unchanged incoming note as specified in `heliotrop:helio-end`.
- Other recurring documents (session notes) are retained by count, never by age: keep the newest N, N from the
  document's rules; propose 5 when none is set.

## Language

- The contract `## Language` gives the conversation language and points to the project's language rule when it has
  one. Without a rule, a document follows the language of the project's documents; in a project with none, the
  conversation language.
- Template headings are translated into the document's language.
- Identifiers, paths and commands stay as they are.
