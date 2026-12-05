# Veyra

<p align="center"><img src="assets/brand/veyra-logo.svg" alt="Veyra — Engineering Intelligence for Coding Agents" width="620"></p>

[English](README.md) · [简体中文](README.zh-CN.md)

**Persistent, evidence-backed engineering memory and hybrid retrieval for coding agents.** Veyra learns the lessons your agent already paid for, remembers the ones that held up, and puts them back in front of it the next time the same problem appears.

[![npm](https://img.shields.io/npm/v/@lovedolove/veyra?color=16a34a)](https://www.npmjs.com/package/@lovedolove/veyra)
[![CI](https://github.com/LoveDoLove/Veyra/actions/workflows/ci.yml/badge.svg)](https://github.com/LoveDoLove/Veyra/actions/workflows/ci.yml)
[![node](https://img.shields.io/badge/node-%3E%3D22.12%20%3C25-16a34a)](https://github.com/LoveDoLove/Veyra/blob/main/package.json)
[![license](https://img.shields.io/badge/license-MIT-16a34a)](https://github.com/LoveDoLove/Veyra/blob/main/LICENSE)

Local SQLite storage. Per-workspace isolation. No daemon. No API keys. Dual-access support for **DeepSeek Harness (DSH)** and **Claude Code** (via Model Context Protocol).

---

## Core Features

- **Grounded Memory**: Every record carries evidence anchors into the repository. Unverifiable claims are never stored as truth.
- **Claude Code Integration**: Native Claude Plugins support (`.claude-plugin`) and MCP Server support allowing Claude Code to search, store, and traverse engineering memory and graph projections.
- **Read-Time Trust Evaluation**: Freshness and trust are evaluated on every read against live repository state (`trusted`, `stale`, `contradicted`).
- **Strict Workspace Isolation**: Partitioned into rooms keyed by workspace identity. Two workspaces on the same repository never leak memory.
- **Zero Repo Pollution**: All state lives outside your repository (`$DSH_HOME/veyra` or `VEYRA_HOME`).

---

## Quick Start (Claude Code)

Install Veyra as a native Claude Plugin via the plugin marketplace:

```sh
# Inside Claude Code:
/plugin marketplace add LoveDoLove/Veyra
/plugin install veyra@veyra-marketplace
```

Alternatively, for local plugin development or global CLI registration:
```sh
# Local plugin testing
claude --plugin-dir /path/to/veyra

# Legacy global MCP registration
npm install -g @lovedolove/veyra
veyra plugin install claude
```

Restart Claude Code and type `/mcp` to verify that Veyra's tools (`veyra_search`, `veyra_remember`, `veyra_graph`) are active.

---

## Quick Start (DeepSeek Harness)

Add Veyra as a DSH plugin:

```sh
dsh plugin --profile web add @lovedolove/veyra
```

---

## License

MIT © LoveDoLove
