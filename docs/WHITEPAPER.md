# Veyra: Engineering Intelligence for Coding Agents

[English](WHITEPAPER.md) · [简体中文](WHITEPAPER.zh-CN.md)

**Technical Whitepaper — `@lovedolove/veyra` v0.8.5**

This edition describes the current release. Every implementation claim is traceable to the source tree in `src/`. Veyra provides persistent, evidence-backed engineering memory and hybrid retrieval for coding agents across DeepSeek Harness (DSH) and Claude Code (via Model Context Protocol).

---

## 1. Executive summary

Coding agents repeatedly re-derive what a project already knows: why a build flag exists, which fix was tried and rejected, what constraint governs a module, and what changed since last week. Veyra gives them a persistent, workspace-isolated **engineering memory** that is:

- **Grounded.** Every record carries evidence anchors into the repository. A path that cannot be resolved is never evidence.
- **Trustable by construction.** Authority is an explicit ladder (`candidate → derived → canonical`). Only an explicit human action reaches `canonical`. Similarity to the current task never confers authority.
- **Change-aware.** Freshness and trust are evaluated at read time against the repository, so drifted knowledge is demoted instead of silently served.
- **Dual-Access (DSH & Claude Code).** Operates seamlessly as a DSH Cordis plugin and as a standalone Model Context Protocol (MCP) server for Claude Code CLI (`veyra plugin install claude`).

---

## 2. The problem

A context window is a working set, not a store. Across sessions an agent loses:

1. **Architecture rationale** — why this database, why this boundary, which approach was rejected and for what symptom.
2. **Troubleshooting history** — the root cause of a fixed bug, the remedy that worked, and the ones that did not.
3. **Constraints** — "must support Node 22", "no new dependencies", "do not touch this module until the migration lands".
4. **Freshness** — which of the above still hold after the code changed.

Existing mitigations each fail part of this. Conversation history is per-session and ungrounded. Documentation drifts from code. A folder of markdown notes has no lifecycle, no authority model, and no read-time trust evaluation.

Veyra's position: engineering memory is a first-class, per-workspace, evidence-anchored store with explicit authority, validation, and freshness axes, projected into agent context via hybrid retrieval and MCP tool invocation, and re-checked against the repository on every read.

---

## 3. Core Architecture & Claude Code Integration

### 3.1 Dual-Access Model
Veyra supports two primary integration channels:
1. **DSH Cordis Plugin**: Mounted natively inside DeepSeek Harness, managing room stores keyed by workspace identity under `$DSH_HOME/veyra`.
2. **Claude Code MCP Server (`src/mcp-server.mjs`)**: Standard Stdio JSON-RPC server exposing Veyra retrieval (`veyra_search`), memory persistence (`veyra_remember`), graph traversal (`veyra_graph`), and trust-checked context (`veyra_context`).

### 3.2 Global Plugin Management (`veyra plugin install claude`)
Inspired by robust plugin architectures, Veyra provides a global CLI plugin manager (`src/plugin-cli.mjs`) that safely updates `~/.claude.json` with Veyra's MCP server configuration, maintaining atomic backup snapshots (`.veyra-bak`) and content-based ownership checks.

---

## 4. Storage & Invariants

1. **Zero Repo Pollution**: Veyra state remains stored in external directories (`$DSH_HOME/veyra` or `VEYRA_HOME`), never modifying repository files.
2. **Read-Time Trust Computation**: Memories retrieved pass through `src/trust.mjs` to ensure they are not stale or contradicted by current repository changes.
3. **Workspace Isolation**: Partitioned into rooms keyed by workspace identifier (`src/rooms.mjs`), ensuring strict project isolation.
