# Veyra: Engineering Intelligence for Coding Agents

[English](WHITEPAPER.md) · [简体中文](WHITEPAPER.zh-CN.md)

**Technical Whitepaper — `@lovedolove/veyra` v0.8.18**

This edition describes v0.8.18. Every implementation claim is traceable to the source tree in `src/`. Veyra provides persistent, evidence-backed engineering memory and hybrid retrieval for coding agents across Claude Code (via native Claude Plugins & MCP) and DeepSeek Harness (DSH).

---

## 1. Executive Summary

Coding agents repeatedly re-derive what a project already knows: why a build flag exists, which fix was tried and rejected, what constraint governs a module, and what changed since last week. Veyra gives them a persistent, workspace-isolated **engineering memory** that is:

- **Grounded:** Every record carries evidence anchors into the repository. A path that cannot be resolved is never evidence.
- **Trustable by Construction:** Authority is an explicit ladder (`candidate → derived → canonical`). Only an explicit human action reaches `canonical`. Similarity to the current task never confers authority.
- **Change-Aware:** Freshness and trust are evaluated at read time against the repository, so drifted knowledge is demoted instead of silently served.
- **Dual-Access (Claude Code & DSH):** Operates seamlessly as a native Claude Code plugin (`.claude-plugin`, marketplace, SessionStart auto-launch hooks, dual-state skill tools) and as a DSH Cordis plugin.

---

## 2. The Problem: The Ephemeral Context Window

A context window is a working set, not a store. Across sessions an agent loses:
1. **Architecture rationale** — why this database, why this boundary, which approach was rejected and for what symptom.
2. **Troubleshooting history** — the root cause of a fixed bug, the remedy that worked, and the ones that did not.
3. **Constraints** — "must support Node 22", "no new dependencies", "do not touch this module until the migration lands".
4. **Freshness** — which of the above still hold after the code changed.

Existing mitigations fail part of this. Conversation history is per-session and ungrounded. Documentation drifts from code. Static markdown notes lack lifecycle, authority models, and read-time trust evaluation.

Veyra's position: engineering memory is a first-class, per-workspace, evidence-anchored store with explicit authority, validation, and freshness axes, projected into agent context via hybrid retrieval and MCP tool invocation, and re-checked against the repository on every read.

---

## 3. Overall Architecture & Core Concepts

```
┌─────────────────────────────────────────────────────────────┐
3.1 Integration Channels
├── Claude Code (Native Plugins, Marketplace, MCP, Skills)
└── DeepSeek Harness (DSH Cordis Plugin)
┌─────────────────────────────────────────────────────────────┐
3.2 Storage & Isolation Layer
├── External Storage ($DSH_HOME/veyra or VEYRA_HOME)
└── Workspace Rooms (WorkspaceId-keyed SQLite DBs)
┌─────────────────────────────────────────────────────────────┐
3.3 Retrieval & Trust Pipeline
├── Hybrid Retrieval (Semantic + Lexical + Causal + Code Anchor)
└── Read-Time Trust Evaluation (src/trust.mjs)
└─────────────────────────────────────────────────────────────┘
```

### 3.1 Dual-Access Integration Channels
- **Claude Code**: Packaged under `.claude-plugin/` with `.mcp.json` and `marketplace.json`. SessionStart lifecycle hooks (`hooks/hooks.json`) automatically start the standalone Network Graph UI server (`scripts/serve-ui.mjs`). Bundled skills use dual-state tool names (`veyra__veyra_...` / `veyra_...`).
- **DeepSeek Harness (DSH)**: Mounted natively as a Cordis plugin, managing room stores keyed by workspace identity.

### 3.2 Evidence Grounding & Redaction
- **Evidence Anchors**: Every durable memory links to repository file paths, line ranges, or commands.
- **Pii & Secret Redaction**: All write paths pass through `src/redact.mjs` before storage.

---

## 4. Technical Design

### 4.1 Hybrid Retrieval Scoring (`src/retrieve.mjs`)
Veyra's retrieval engine computes a fused score combining:
- Semantic and keyword relevance.
- Causal marker affinity (`cause`, `fix`, `root`, `bug`, etc.).
- Code anchor affinity (`codeAnchorAffinity` evaluating changed files).
- Temporal validity and trust constraints.

### 4.2 Lifecycle & Maintenance
- Automated health reports (`memoryHealth`) categorize records into verified, reviewed, unverified, stale, invalid, contradicted, unresolved, negative, and protected.
- Guided curation skills (`veyra-memory-curation`, `veyra-memory-bootstrap`) enforce safe lifecycle transitions (`KEEP`, `SUPERSEDE`, `INVALIDATE`, `FORGET`, `TOMBSTONE`, `REVALIDATE`).

---

## 5. Future Roadmap

1. **Multi-Agent Collaborative Memory Sync**: Peer-to-peer workspace memory federation across distributed developer environments.
2. **Advanced Graph Intelligence**: Deep integration with call-graph and AST-diff analysis for real-time drift detection.
3. **Ecosystem Expansion**: Broadening native plugin support across additional IDE extensions and agent runners.
