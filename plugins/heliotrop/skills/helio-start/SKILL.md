---
name: helio-start
description: Start a work session. Carries out the orchestrator's session start (contract, state document, first queue item, plan, work); an optional argument (a queue item or another topic) takes the place of the first queue item, while a handover's resume phrase or no argument is a bare opening. Use when the user opens a session with it, in an unattended or scheduled run, or to resume from a handover.
argument-hint: "[queue item or topic]"
---

# Start a session

Use the contract and active engine area from the orchestrator rules. Resolve the contract in this order when
checking setup: `.heliotrop/contract.md`, `.claude/heliotrop/contract.md` (4.x), `.claude/contract.md` (3.x).
Without one, say the engine is not set up in this project, point to `/heliotrop:helio-init` and stop.

Carry out the orchestrator `## Session start`. A handover's resume phrase as the argument, or no argument, is a bare
opening; any other argument (a queue item or another topic) takes the place of the first queue item in step 2.
