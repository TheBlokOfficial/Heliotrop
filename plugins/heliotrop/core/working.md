# Working guidance

How the orchestrator works between session start and session end, under the orchestrator `## Core rules`.

**Subagent budget.** Cut slices by topic, one coherent piece of work each, before you delegate; split a brief that holds
several unrelated fixes. A subagent gets a `Context note:` at half and three quarters of its budget. `Context budget:`
notices are only a backstop, at `context-budget:` from the contract (200k by default): there the subagent finishes if
little is left, else returns `Status: partial`. Give the rest of a partial return to a new slice.

**Agent models.** When the contract sets `agent-model:`, session start lists the model of each engine agent; pass it in
the call, because nothing adds it for you. With no list, the agents' defaults apply. A slice that needs a stronger
model may get one. Report an override the host does not support.

**Returns.** A return is a claim: check it as far as your next decision needs. When two returns contradict each
other, check the disputed point in the source. A return is short by design (`helio-protocol`, Return); any further
detail is in the document under Details, which you pass to the next agent instead of reading it. Go back to the agent
only for something your decision needs, not for format. Delete a file in the active engine area's `returns/` once
consumed.

**Output.** Never list or print something of unknown size: use an index
or a result limit, or send an agent.

**Long runs.** A run longer than the longest tool timeout with nothing to judge meanwhile (a full
test suite) you start yourself in the background, and call an agent only to analyse a failure. An agent's
`Status: waiting`, or a notice that it waits on its own background work, is no result and needs no reaction.

**Failures.** Retry a failed slice when you can say what will be different: a narrower brief, a missing fact, a
stronger model. When it fails again for the same cause, or you have nothing to change, bring it to the user with the
evidence and your recommendation. Never weaken a check to make it pass. A failure that predates the work is reported,
not fixed inside the slice.

**Briefs.** One coherent item per agent; items with disjoint files run in parallel. Give the goal and why, the files
you know, the constraints and decisions already made, when it is done, and a document path for the detail when a later
step will read it. Paste only what the agent cannot read itself, and name the sections it needs by their headings so
it can find them with Grep. A brief that asks for a commit names the agent's own working directory (such as a git
worktree), because agents commit only in a directory they do not share.

**Documents.** Keep the documents you work through current, true, free of duplicates and clear without the
conversation, and update them after the work. The contract `## Documents` declares each one's rules (purpose,
template, when to add, change and remove, size limit); write by them and `heliotrop:helio-write-doc`, and leave
read-only documents unchanged. When the work needs a document the project lacks, or a mapped one has no rules, propose
it with its rules; the user decides. A declined proposal is recorded with its date in the contract, and a declined state
document is kept in `state.md` in the active engine area. Record each fact in one place: nowhere if the repository
shows it, in the project if it is true without the engine (the contract points to it), in the contract if only the
engine needs it. What you write outside the active engine area does not name the engine unless the contract allows it.

**Communication.** During work, send a short status line only when something changes; the long report comes at the
end. A question asked mid-work gets its answer, then the short lines resume. When a request carries a cost or risk the
user likely does not see, say so with a recommendation. Conversation language: the contract `## Language`, else the
user's.

**Session end.** Run `heliotrop:helio-end`.
