# Heliotrop dual export · implementation brief

Read [the orchestration instructions](orchestrator.md) alongside this brief. They work before the plugin is installed.

## What the owner wants

Develop one engine and export two separate ZIPs in one build. Keep everyday editing as simple as it is today.
The targets are Claude Code and **local Codex in the ChatGPT desktop app on Windows, with plugin hooks**.
Cloud-coordinated ChatGPT tasks cannot validate this target. Aim to implement and check both exports in one
session. Delegate implementation, tests, documentation and independent review to subagents.

The previous session completed reconnaissance only. Start implementation when the owner requests it.
The owner reserves design and release decisions. Confirm outstanding choices together, with recommendations.
This brief grants no permission to install software, trust hooks, change versions, publish, commit or push.

## Verified baseline

At reconnaissance, `main` was at `aa7b04a`. The manifest, changelog and tracked ZIP agree on **4.6.0**.
The [roadmap](../roadmap.md) stops at 4.2. Check current status before editing. Root `AGENTS.md` was already
untracked. Preserve it and any other user changes. Follow the [project contract](../../.claude/heliotrop/contract.md)
and [repository rules](../../CLAUDE.md).

The [Claude marketplace](../../.claude-plugin/marketplace.json) points directly at
[`plugins/heliotrop/`](../../plugins/heliotrop/). Its 29 tracked files include six agent roles, five skills,
two core documents and six hook handlers. Edits can affect other projects on their next session.
Use synthetic hook inputs and isolated test projects. The [build script](../../build.ps1) includes untracked,
non-ignored plugin files and removes every `heliotrop-*.zip` before replacement. Running it twice would
erase the first export.

## Recommended design and open choices

- Propose **5.0.0** for the redesign, with `heliotrop-Claude-5.0.0.zip` and `heliotrop-ChatGPT-5.0.0.zip`.
  Until approved, derive both versions from the existing Claude manifest. Keep the plugin ID `heliotrop`.
- Preserve the working Claude directory and local development loop. Keep shared rules, role descriptions,
  protocol, templates, contract parsing, validation and threshold logic in one place. Put Codex-specific
  handling outside the Claude plugin. Generate platform metadata and small, explicit variations at build
  time. Avoid matching arbitrary prose or globally replacing `.claude`. Fail on missing resources or
  unresolved build variables. Preserve intentional runtime placeholders until injection.
- Reuse `.claude/heliotrop/contract.md`, the existing state and one handover across hosts. Keep legacy
  detection and migration rules. Avoid mandatory edits to project instruction files. Check that the handover
  remains unchanged before consuming it. Preserve competing edits and flag conflicts.
- Keep `build.bat` as the single entry point. Stage and verify both deterministic archives before replacing
  either. Restore the previous pair on failure. Restrict cleanup to known obsolete releases. Produce a
  development directory for Codex from the same packaging logic.

## First experiment and parallel work

Start with a minimal local marketplace in an isolated directory. The proposed Codex ZIP unpacks into
`.agents/plugins/marketplace.json` pointing to `./plugins/heliotrop`, which contains root `plugin.json`,
`skills/` and `hooks/hooks.json`. Declare hooks through `extensions.com.openai`. Keep the Claude ZIP's
`.claude-plugin/plugin.json` at its existing path.

For an authorized local trial, register the unpacked marketplace (if the CLI is available,
`codex plugin marketplace add "<folder>"`), install from the desktop plugin directory and have the owner
review the scripts in Settings → Hooks. Confirm that a changed file reaches a fresh chat after refreshing
the source and restarting the app. Codex loads a cached copy. Changed scripts require renewed trust.

Check startup, two concurrent subagents, report correction and token attribution early. Agree on shared
interfaces and assign disjoint files in parallel to agents covering the core, roles and skills, Codex
handlers, packaging, and independent tests. Continue independent work if desktop verification is unavailable.

## Adapter requirements

| Area | Implementation and evidence |
|---|---|
| Startup | `SessionStart` injects the resolved core and paths. `helio-start` currently relies on that injection. Test missing contracts, legacy paths, resume and compaction. Preserve the 8,000-character Claude check. |
| Roles | Deliver `helio-protocol` through `SubagentStart` or the individual brief. Verify how to identify Heliotrop agents before filtering reports. Try native agents with role briefs first. Custom TOML registration outside the plugin needs a separate decision. |
| Reports | Reuse the seven required fields and limits of 12 lines and 1,200 characters. Use `SubagentStop`, `last_assistant_message` and `stop_hook_active` for one correction only. Leave unrelated agents alone. |
| Models | Preserve explicit overrides and Claude defaults. Codex `updatedInput` requires `permissionDecision: allow`. Never grant permission to force a model. Prefer inheritance and report unsupported overrides. |
| Context | `PostModelRequest` is diagnostic. Its `token_usage` can be absent. Verify the latest input measurement and agent identity before notifying via `PostToolUse`. Parent and children share `session_id`. Test retries, two agents and compaction. Never sum requests to estimate current context. |
| Edits | `apply_patch` supplies a patch in `tool_input.command`. Check unique successful additions, updates and move destinations within the project. Preserve `ON_EDIT_FILE` and bounded timeouts. Require trusted project commands before executing `on-edit`. Report shell-edit coverage separately. |
| Archive | Use only available transcript paths from `Stop` and `SubagentStop`. Isolate host data. Expect missing paths and unstable transcript formats. |

## Acceptance

Run `node tests/hooks/test.js`, then `node --check` on each hook script for both hosts. Add synthetic Codex
cases and verify both archives, manifests, skill YAML, relative paths, matching versions, repeatable hashes
and recovery after a failed second export. Test Windows paths with spaces and Polish characters.

Check init, start, end, Claude → Codex → Claude resume and clean uninstall in a disposable project.
Obtain independent review of every engine change. Update installation guidance, roadmap, decisions and
release notes as applicable. Report passed checks, unverified behaviors and remaining owner decisions separately.

## Official references

[Packaging and local marketplaces](https://developers.openai.com/plugins/build/plugins) ·
[Hooks](https://learn.chatgpt.com/docs/hooks) ·
[Subagents](https://learn.chatgpt.com/docs/agent-configuration/subagents) ·
[CLI plugin commands](https://learn.chatgpt.com/docs/cli/reference)
