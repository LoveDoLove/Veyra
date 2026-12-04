# Design: Veyra Integration for Claude Code

## 1. Overview

This document specifies the architectural design for integrating **Veyra** (`@lovedolove/veyra`) with **Claude Code**, enabling Claude Code to access, query, and update Veyra's persistent engineering memory and DSH store through the **Model Context Protocol (MCP)**.

## 2. Architecture & Transport

Claude Code communicates with external tool providers via MCP over standard I/O (`stdio`). Veyra provides an MCP server entrypoint (`src/mcp-server.mjs`) that wraps Veyra's storage (`src/store.mjs`), retrieval (`src/retrieve.mjs`), and learning (`src/learn.mjs`) engines.

```text
┌────────────────────────┐         MCP (Stdio)          ┌────────────────────────┐
│                        │ ◄──────────────────────────► │  src/mcp-server.mjs    │
│      Claude Code       │                              │  (Veyra MCP Adapter)   │
│                        │                              └───────────┬────────────┘
└────────────────────────┘                                          │
                                                                    ▼
                                                        ┌────────────────────────┐
                                                        │ Veyra Core Engines     │
                                                        │ • store.mjs            │
                                                        │ • retrieve.mjs         │
                                                        │ • learn.mjs            │
                                                        │ • trust.mjs            │
                                                        └────────────────────────┘
```

## 3. MCP Tools Specification

Veyra exposes the following tools to Claude Code:

### 3.1 `veyra_search`
- **Description**: Search Veyra's knowledge base and DSH memory store for relevant engineering lessons, decisions, and patterns.
- **Parameters**:
  - `query` (string, required): Natural language search query or keywords.
  - `limit` (number, optional): Maximum results to return (default: 5).
- **Implementation**: Delegates to `src/retrieve.mjs` (`unifiedRetrieve`).

### 3.2 `veyra_remember`
- **Description**: Store a new engineering lesson, root cause, or decision into Veyra's persistent memory store.
- **Parameters**:
  - `content` (string, required): The core fact, lesson, or decision.
  - `kind` (string, optional): One of `observation`, `memory`, `knowledge`, `evidence`.
  - `confidence` (string, optional): `low`, `medium`, `high`.
- **Implementation**: Delegates to `src/learn.mjs` and `src/store.mjs`.

### 3.3 `veyra_context`
- **Description**: Retrieve active project memory, active DSH focus, and trust-checked guidance for the current repository state.
- **Parameters**:
  - `path` (string, optional): Target file or subsystem path.
- **Implementation**: Delegates to `src/context.mjs` and `src/trust.mjs`.

### 3.4 `veyra_graph`
- **Description**: Retrieve local graph neighborhood and relationship edges (`updates`, `extends`, `contradicts`, `supersedes`) around a memory node.
- **Parameters**:
  - `id` (string, required): Root memory record ID.
  - `hops` (number, optional): Traversal depth (default: 1, max: 2).
- **Implementation**: Delegates to `src/graph.mjs` (`localGraph`).

## 4. MCP Resources Specification

Veyra exposes readable resources under the `veyra://` URI scheme:
- `veyra://memory/active`: Active project memories and constraints.
- `veyra://memory/rooms/{roomId}`: Room-specific memory partitions.
- `veyra://graph/neighborhood/{id}`: Local graph projection around a memory node.

## 5. Setup & Configuration

Users register Veyra with Claude Code using the MCP CLI:

```bash
claude mcp add veyra -- node /path/to/veyra/src/mcp-server.mjs
```

Alternatively, configure via `.claude/settings.json` or global configuration:
```json
{
  "mcpServers": {
    "veyra": {
      "command": "node",
      "args": ["/absolute/path/to/veyra/src/mcp-server.mjs"]
    }
  }
}
```

## 6. Invariants & Guarantees

1. **Zero Repo Pollution**: Veyra state remains stored in `$DSH_HOME/veyra` or external paths, never modifying the user's repository files.
2. **Read-Time Trust Computation**: Memories retrieved by Claude Code pass through `src/trust.mjs` to ensure they are not stale or contradicted by current repository changes.
3. **Orthogonal Dimensions Preserved**: Authority (`candidate`, `derived`, `canonical`) and validation states are strictly respected during MCP tool interactions.
