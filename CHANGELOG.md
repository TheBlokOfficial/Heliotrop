# Changelog

One entry per major version; smaller ones are in the commits.

## 6.0.0 — 2026-12-27

A light engine: two skills, `orchestrator` and `developer`, and three agents replace the contract, the injected rules,
the session procedures, the templates and all hooks. A project has one document for the user and, when needed, a
handover note. The Codex variant is gone. Each project has to be moved over:
[Moving a project from 5.x](README.md#moving-a-project-from-5x).

## 5.0.0 — 2026-12-18

Heliotrop also ran in local Codex sessions in the ChatGPT desktop app, sharing the project contract and state with
Claude Code. Commands run after an edit needed the user's local approval. Later 5.x versions simplified the context
limits and made the orchestrator evaluate an idea before acting on it.

## 4.0.0 — 2026-11-03

Everything the engine owned moved to `.claude/heliotrop/`, and the project's own files no longer mentioned it. The engine
stopped imposing document types and formats and worked with the documents a project already had. Later 4.x versions
added the `helio-` skill names and a fixed format for subagent reports.

## 3.0.0 — 2026-10-30

A project contract with a fixed structure, `.claude/contract.md`, replaced the free-form project notes. Without a
contract the engine stayed inactive in a project. Changes had to be verified, reviewed and tested, a requirement
dropped again in 3.1.

## 2.0.0 — 2026-10-30

A redesign into a shorter engine, about half the text of 1.x: four hard rules, and guidance with reasons instead of
procedure. Short, optional project notes replaced the contract, and session kinds, triage and the planning skill were
removed.

## 1.0.0 — 2026-10-30

The `stack` plugin redesigned and renamed Heliotrop. It brought session kinds, sorting of the user's messages during
work, context limits for the main session, a standard set of project documents with templates, and a handover between
sessions.
