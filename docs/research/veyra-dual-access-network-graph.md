# Research & Design: Dual-Access Network Graph for Veyra (DSH, Claude Code, & Browser IP:Port)

## 1. Problem Statement
Veyra currently provides a DSH-integrated Network Graph WebUI (`src/webui.mjs` serving `/veyra` and `/veyra/graph`) and is expanding support for Claude Code via MCP. To make the network graph fully compatible with both DSH and Claude Code while enabling direct browser access via `ip:port`, we need a unified daemon / server architecture.

## 2. Architecture for Dual-Access

```text
┌────────────────────────────────────────────────────────┐
│                      Veyra Daemon                      │
│                                                        │
│  ┌──────────────────────┐    ┌──────────────────────┐  │
│  │    MCP Stdio Server  │    │ HTTP Server (Express/│  │
│  │    (Claude Code)     │    │ Node http on ip:port)│  │
│  └──────────┬───────────┘    └──────────┬───────────┘  │
└─────────────┼───────────────────────────┼──────────────┘
              │                           │
              ▼                           ▼
      Claude Code CLI               Browser (http://ip:port/veyra)
              │                           │
              └─────────────┬─────────────┘
                            ▼
               ┌─────────────────────────┐
               │  Veyra Core Engines     │
               │  • store.mjs            │
               │  • graph.mjs            │
               │  • retrieve.mjs         │
               └─────────────────────────┘
```

## 3. Key Integration Mechanisms

### 3.1 HTTP Server & WebUI (`src/webui.mjs` + HTTP daemon)
- Bind the HTTP server to `0.0.0.0:<port>` (configurable via `VEYRA_PORT` or `DSH_PORT`, defaulting to `18787` or similar).
- Expose static HTML/SVG visualization at `/veyra`.
- Expose JSON APIs at `/veyra/graph`, `/veyra/search`, and `/veyra/record`.

### 3.2 Claude Code MCP Bridge
- The MCP server (`src/mcp-server.mjs`) provides tools (`veyra_search`, `veyra_graph`, `veyra_remember`) and resources (`veyra://graph/neighborhood/{id}`).
- When Claude Code interacts with the graph, the MCP tool returns both structured graph data and a clickable web link (`http://<ip>:<port>/veyra?id=<id>`) so the user can instantly open the interactive visual network graph in their browser.

### 3.3 DSH Plugin Compatibility
- Retain DSH route registration (`WEBUI_PATH = '/veyra'`) so DSH instances mount the same WebUI seamlessly without breaking existing DSH deployments.

## 4. Implementation Steps
1. **Unified Daemon Runner (`src/server.mjs`)**: Spin up both the MCP Stdio handler and the HTTP WebUI server concurrently.
2. **Browser Accessibility**: Ensure CORS headers and bind address `0.0.0.0` allow access from any IP and port combination.
3. **URL Enrichment in MCP**: Include web-view links in MCP tool responses so Claude Code agents can direct users to the browser UI.
