# Veyra Standalone Daemon Design: Dual-Access MCP & HTTP WebUI Server

**Status:** design proposal and architecture specification.
**Target File:** `/home/lovedolove/projects/Veyra/docs/research/veyra-standalone-daemon-design.md`
**Related:** `docs/design-veyra-claude-code.md`, `docs/research/veyra-dual-access-network-graph.md`, `src/webui.mjs`, `src/mcp-server.mjs`, `src/memory-server.mjs`.

---

## 1. Overview & Motivation

Veyra v0.8.1 removed OpenCode integration and focused on DSH integration and Claude Code MCP support. In DSH deployments, Veyra runs as a Cordis plugin where the host provides the HTTP `webServer` service and the workspace registry.

However, users running Claude Code outside of DSH or operators wanting an independent, zero-dependency local instance of Veyra need a **standalone daemon** that:
1. Runs the **Model Context Protocol (MCP) Stdio server** for Claude Code communication.
2. Runs an **independent HTTP server** (defaulting to Veyra's dedicated port `19876`, configurable via `VEYRA_PORT`) serving the Veyra Network Graph WebUI (`/veyra`) and associated JSON APIs (`/veyra/graph`, `/veyra/record`, `/veyra/search`, `/veyra/workspaces`).
3. Bridges CLI agent interactions with interactive browser visualizations by embedding clickable HTTP links in MCP tool responses.

---

## 2. Architecture & Top-Level Design

```text
┌────────────────────────────────────────────────────────────────────────┐
│                        Veyra Standalone Daemon                         │
│                                                                        │
│  ┌─────────────────────────┐          ┌─────────────────────────────┐  │
│  │   MCP Stdio Transport   │          │   HTTP Server (node:http)   │  │
│  │   (Claude Code Client)  │          │   (0.0.0.0 / 127.0.0.1)     │  │
│  └───────────┬─────────────┘          └──────────────┬──────────────┘  │
│              │                                       │                 │
│              ▼                                       ▼                 │
│  ┌─────────────────────────┐          ┌─────────────────────────────┐  │
│  │    src/mcp-server.mjs   │          │     src/webui.mjs           │  │
│  │    (JSON-RPC Handler)   │          │     (handleVeyraHttp)       │  │
│  └───────────┬─────────────┘          └──────────────┬──────────────┘  │
│              │                                       │                 │
│              └───────────────────┬───────────────────┘                 │
│                                  ▼                                     │
│                     ┌─────────────────────────┐                        │
│                     │  Veyra Memory Server    │                        │
│                     │  (Standalone Resolver)  │                        │
│                     └────────────┬────────────┘                        │
│                                  ▼                                     │
│                     ┌─────────────────────────┐                        │
│                     │  Core Stores & DSH Home │                        │
│                     │  • store.mjs            │                        │
│                     │  • graph.mjs            │                        │
│                     │  • retrieve.mjs         │                        │
│                     └─────────────────────────┘                        │
└────────────────────────────────────────────────────────────────────────┘
```

---

## 3. Component Breakdown

### 3.1 Daemon Entrypoint (`src/daemon.mjs`)
The daemon acts as the unified process runner. It initializes:
1. **Veyra Home Directory**: Resolves `VEYRA_HOME` or `DSH_HOME` (defaulting to `~/.veyra`).
2. **Standalone Memory Server**: Instantiates a lightweight memory server wrapper that implements path-to-room resolution without requiring a DSH Cordis host context.
3. **HTTP Server**: Spawns a Node.js native `http` server using `node:http`.
4. **MCP Stdio Handler**: Hooks `process.stdin` and `process.stdout` to JSON-RPC request/response loops identical to `src/mcp-server.mjs`.
5. **Signal Handling**: Gracefully shuts down HTTP listener and flushes/closes store handles (`closeAllStores()`) on `SIGINT` / `SIGTERM`.

### 3.2 HTTP Server & WebUI (`src/webui.mjs`)
- Uses `node:http` to listen on `VEYRA_HOST` (default `127.0.0.1` for security; `0.0.0.0` for containerized/remote access) and `VEYRA_PORT` (default `18787`).
- Routes incoming requests to `handleVeyraHttp(runtime, req, res)`.
- Supports endpoints:
  - `GET /veyra`: Serves the vanilla SVG interactive Network Graph UI (`graphPage()`).
  - `GET /veyra/graph?id=<id>&cwd=<path>&hops=<hops>`: Returns local graph neighborhood or workspace overview JSON.
  - `GET /veyra/record?id=<id>&cwd=<path>`: Returns compact record details, incoming relations, and contradictions.
  - `GET /veyra/search?q=<query>&cwd=<path>`: Returns hybrid search results.
  - `GET /veyra/workspaces`: Returns registered standalone workspaces.

### 3.3 Standalone Workspace Resolver
In DSH mode, workspaces are resolved via DSH's registry service. In standalone daemon mode, workspace resolution follows a deterministic fallback strategy:
1. **Explicit CWD Query Parameter**: Clients pass `?cwd=/absolute/path/to/project`.
2. **Default Workspace**: If no `cwd` is provided in standalone mode, it defaults to the daemon process working directory (`process.cwd()`) or scans known registered standalone repositories in `$VEYRA_HOME/registry.json`.
3. **Room Mapping**: Each unique workspace path maps to a stable room store under `$VEYRA_HOME/rooms/w_<hash>/`.

### 3.4 MCP URL Enrichment & CLI Bridge
When Claude Code invokes MCP tools (`veyra_search`, `veyra_graph`, `veyra_remember`), the tool response includes both structured text and a direct browser URL:
- Example: `http://127.0.0.1:18787/veyra?id=vey_1a1c9907fef`
- This allows developers to instantly jump from the terminal agent output to the interactive visual graph in their web browser.

---

## 4. Proposed Implementation Skeleton (`src/daemon.mjs`)

```javascript
/**
 * Veyra Standalone Daemon
 * Runs MCP Stdio server and HTTP WebUI server concurrently.
 */

import http from 'node:http'
import { resolve } from 'node:path'
import readline from 'node:readline'
import { openCentralStore, openRoomStore, closeAllStores } from './store.mjs'
import { recall } from './retrieve.mjs'
import { localGraph, overviewGraph } from './graph.mjs'
import { handleVeyraHttp } from './webui.mjs'

export function startDaemon({ port = Number(process.env.VEYRA_PORT) || 19876, host = '127.0.0.1', veyraHome } = {}) {
  const resolvedHome = veyraHome || process.env.VEYRA_HOME || process.env.DSH_HOME || resolve(process.env.HOME || '.', '.veyra')
  fs.mkdirSync(resolvedHome, { recursive: true })
  
  // Standalone runtime context
  const runtime = {
    veyraHome: resolvedHome,
    memoryServer: {
      resolver: {
        resolvePath: (cwd) => ({
          ok: true,
          binding: {
            roomId: 'w_' + Buffer.from(cwd || process.cwd()).toString('hex').slice(0, 16),
            workspacePath: cwd || process.cwd(),
            title: 'Standalone Workspace'
          }
        }),
        list: () => [{ id: 'default', title: 'Current Workspace', path: process.cwd() }]
      },
      storesForPath: (cwd) => {
        const workspacePath = cwd || process.cwd()
        const roomId = 'w_' + Buffer.from(workspacePath).toString('hex').slice(0, 16)
        return {
          ok: true,
          cwd: workspacePath,
          projectId: roomId,
          projectStore: openRoomStore(resolvedHome, roomId),
          reusableStore: openCentralStore(resolvedHome)
        }
      }
    }
  }

  // 1. HTTP Server for WebUI
  const server = http.createServer((req, res) => {
    // Enable CORS for standalone usage
    res.setHeader('Access-Control-Allow-Origin', '*')
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS')
    if (req.method === 'OPTIONS') {
      res.writeHead(204)
      res.end()
      return
    }
    handleVeyraHttp(runtime, req, res)
  })

  server.listen(port, host, () => {
    fs.writeFileSync(resolve(resolvedHome, 'port.lock'), String(port), 'utf8')
    process.stderr.write(`[veyra] Standalone WebUI running at http://${host}:${port}/veyra\n`)
  })

  // 2. MCP Stdio Server
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
    terminal: false
  })

  rl.on('line', async (line) => {
    if (!line.trim()) return
    try {
      const msg = JSON.parse(line)
      const { id, method, params } = msg

      if (method === 'initialize') {
        sendResponse(id, {
          protocolVersion: '2024-11-05',
          capabilities: { tools: {}, resources: {} },
          serverInfo: { name: 'veyra-standalone-daemon', version: '0.8.1' }
        })
      } else if (method === 'tools/list') {
        sendResponse(id, { tools: [
          {
            name: 'veyra_search',
            description: 'Search Veyra memory knowledge base.',
            inputSchema: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] }
          },
          {
            name: 'veyra_graph',
            description: 'Retrieve local graph neighborhood with browser WebUI link.',
            inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] }
          }
        ]})
      } else if (method === 'tools/call') {
        const { name, arguments: args } = params || {}
        const stores = runtime.memoryServer.storesForPath(process.cwd())
        let resultText = ''

        if (name === 'veyra_search') {
          const results = recall({ projectStore: stores.projectStore, query: args.query, limit: args.limit || 5 })
          resultText = JSON.stringify(results, null, 2)
        } else if (name === 'veyra_graph') {
          const graph = localGraph({ projectStore: stores.projectStore, id: args.id, hops: args.hops || 1 })
          const webUrl = `http://${host}:${port}/veyra?id=${encodeURIComponent(args.id)}`
          resultText = JSON.stringify({ ...graph, webViewUrl: webUrl }, null, 2)
        }

        sendResponse(id, { content: [{ type: 'text', text: resultText }] })
      }
    } catch (err) {
      // ignore malformed JSON
    }
  })

  process.on('SIGINT', () => {
    server.close()
    closeAllStores()
    process.exit(0)
  })
}

function sendResponse(id, result) {
  process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, result }) + '\n')
}
```

---

## 5. Configuration & Deployment

### 5.1 Environment Variables
- `VEYRA_PORT`: Port for the HTTP WebUI server (default: `18787`).
- `VEYRA_HOST`: Host bind address (default: `127.0.0.1`).
- `VEYRA_HOME` / `DSH_HOME`: Storage directory for Veyra rooms and central store (default: `~/.veyra`).

### 5.2 Claude Code Integration
To register the standalone Veyra daemon in Claude Code settings (`~/.claude/settings.json`):
```json
{
  "mcpServers": {
    "veyra": {
      "command": "node",
      "args": ["/absolute/path/to/veyra/src/daemon.mjs"]
    }
  }
}
```

---

## 6. Security & Invariants
1. **Loopback Default**: By default, binding to `127.0.0.1` ensures that the WebUI and API are only accessible locally, preventing accidental credential or memory exposure on network interfaces.
2. **Zero Repo Pollution**: All SQLite storage files (`rooms/`, `central.db`) reside exclusively under `VEYRA_HOME`, never modifying repository files.
3. **Graceful Degradation**: HTTP and MCP errors fail closed with clean JSON error payloads and do not crash the daemon process.
