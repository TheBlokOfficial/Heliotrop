---
name: helio-write-doc
description: Rules for the documents the engine writes or updates (only what was decided and with its source, one fact in one place, concise, the project's own format), document rules and lifecycle, and default templates for a new document. Load before writing or editing a document yourself; preloaded into doc-writer.
---

# Writing documents

Applies to what the engine writes or updates: project documents, agent instructions, handover notes, the contract.

1. Decided, not merely said. Write a rule or decision only when it was decided, in neutral terms, without the
   conversation's analogies, examples or story. A decision that binds later work carries its date and source: the user's
   decision, evidence (link) or an assumption. What was said with a doubt keeps the doubt. An idea nobody decided on is
   not written as a rule.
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

A document's rules (purpose, template, when to add, change and remove, size limit) are in the contract `## Documents`
or the document map it points to. The comment at the top of a template here gives the defaults for its type; the
project's rules replace them, limits included.

A template the project declares is binding: its sections, in its order, and no content that belongs to none of them. It
binds new documents and what you add; an existing document that departs from it keeps its shape, and you report that. To
change the shape, propose it; the user decides. Before adding, check that the "add" rule is met. Leave frozen parts and
status fields alone unless the brief or the user says otherwise.

Look a record up in its index (a directory's `README.md` or the register's headings), not by listing or reading the
whole set, and update the index line together with the record. Without an index, search the titles with a result limit
and propose adding one.

## Lifecycle

What to propose where the document's rules are silent. They apply without a decision only to documents created from
this skill's default templates.

- Size limit: the template's limit, else propose one. A document stays within it. When an edit would exceed it,
  condense or remove finished content instead of growing.
- Finished items are deleted, not kept as "Done" lists; the repository history and the decision register keep them.
- The handover is one shared place, with a `## Handover` section in the active area's `state.md` as fallback.
  `heliotrop:helio-end` (Handover) says when a note in it is replaced or removed.
- Other recurring documents (session notes) are retained by count, never by age: keep the newest N, N from the
  document's rules; propose 5 when none is set.

## Language

- The contract `## Language` gives the conversation language and points to the project's language rule when it has
  one. Without a rule, a document follows the language of the project's documents; in a project with none, the
  conversation language.
- Template headings are translated into the document's language.
- Identifiers, paths and commands stay as they are.
