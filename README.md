# Veyra

<p align="center"><img src="assets/brand/veyra-logo.svg" alt="Veyra — Engineering Intelligence for Coding Agents" width="620"></p>

[English](README.md) · [简体中文](README.zh-CN.md)

**Persistent, evidence-backed engineering memory and hybrid retrieval for coding agents.** Veyra learns the lessons your coding agent already paid for, remembers the ones that held up against repository truth, and puts them back in front of your agent the next time the same problem appears.

[![npm](https://img.shields.io/npm/v/@lovedolove/veyra?color=16a34a)](https://www.npmjs.com/package/@lovedolove/veyra)
[![CI](https://github.com/LoveDoLove/Veyra/actions/workflows/ci.yml/badge.svg)](https://github.com/LoveDoLove/Veyra/actions/workflows/ci.yml)
[![node](https://img.shields.io/badge/node-%3E%3D22.12%20%3C25-16a34a)](https://github.com/LoveDoLove/Veyra/blob/main/package.json)
[![license](https://img.shields.io/badge/license-MIT-16a34a)](https://github.com/LoveDoLove/Veyra/blob/main/LICENSE)
[![Marketplace](https://img.shields.io/badge/Claude-Plugins-blueviolet)](https://github.com/LoveDoLove/Veyra)

**Local SQLite storage. Per-workspace isolation. Zero daemon. Zero API keys.** Dual-access support for **Claude Code** (via native Claude Plugins & MCP) and **DeepSeek Harness (DSH)**.

---

## Why Veyra?

Coding agents continuously re-derive what a project already knows: why a build flag exists, which fix was rejected and why, what constraint governs a module, and what changed since last session. 

Veyra bridges this gap by acting as a **persistent engineering brain**:
- **Grounded in Evidence**: Every memory record carries strict repository evidence anchors. Unverifiable claims are never stored as truth.
- **Read-Time Trust Evaluation**: Freshness and trust are computed dynamically on every read against live repository state (`trusted`, `stale`, `contradicted`).
- **Strict Workspace Isolation**: Partitioned into rooms keyed by workspace identity. Two workspaces on the same repository never leak memory.
- **Zero Repo Pollution**: All state lives outside your codebase (`$DSH_HOME/veyra` or `VEYRA_HOME`).

---

## Core Features (v0.9.2)

1. **Native Claude Plugins & Marketplace Support**:
   - Packaged with `.claude-plugin/`, `.mcp.json`, and `marketplace.json` for seamless installation via `/plugin marketplace add`.
2. **Automated Background UI Server**:
   - `SessionStart` lifecycle hooks (`hooks/hooks.json`) automatically launch the Veyra Network Graph WebUI server (`scripts/serve-ui.mjs`) in the background with robust `EADDRINUSE` handling.
3. **Dual-State Skill Tool Namespacing**:
   - Bundled skills (`veyra`, `veyra-memory-bootstrap`, `veyra-memory-curation`) support dual-state tool names (`veyra__veyra_...` / `veyra_...`) ensuring flawless execution inside Claude Code plugin mode.
4. **Hybrid Retrieval & Graph Projections**:
   - Combines semantic similarity, lexical matching, causal markers, and code anchor affinity into a unified recall scoring pipeline.

---

## Quick Start (Claude Code)

Install Veyra as a native Claude Plugin via the marketplace:

```sh
# Inside Claude Code:
/plugin marketplace add LoveDoLove/Veyra
/plugin install veyra@veyra
```

Alternatively, for local plugin development or global CLI registration:
```sh
# Local plugin testing
claude --plugin-dir /path/to/veyra

# Legacy global MCP registration
npm install -g @lovedolove/veyra
veyra plugin install claude
```

Restart Claude Code and type `/mcp`, or use `/veyra:graph` inside a session (plugin commands are namespaced by plugin name; `veyra plugin install claude` also installs a bare `/veyra-graph` personal command) to open the Network Graph (`veyra-graph` on the CLI) and visualize your engineering memory graph.

---

## Quick Start (DeepSeek Harness)

Add Veyra as a DSH plugin:

```sh
dsh plugin --profile web add @lovedolove/veyra
```

---

## Documentation & Whitepaper

- **[Technical Whitepaper (English)](docs/WHITEPAPER.md)** · **[技术白皮书 (简体中文)](docs/WHITEPAPER.zh-CN.md)**
- **[Agent Guidelines & Entry Point](AGENTS.md)**
- **[Command & Tool Reference](docs/reference/commands.md)**

---

## License

MIT © LoveDoLove
