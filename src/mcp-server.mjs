#!/usr/bin/env node
/**
 * Veyra — MCP Server for Claude Code (native plugin adapter)
 * Implements Model Context Protocol over stdio using Node.js standard library.
 *
 * Routes every MCP call through the current Veyra host runtime
 * (`createHostRuntime` + `createToolHarness`) so validation, provenance,
 * workspace routing, and persistence all flow through core contracts — not a
 * second adapter schema. The Claude project directory is supplied via
 * `VEYRA_CLAUDE_PROJECT_DIR` (mapped from `CLAUDE_PROJECT_DIR` in `.mcp.json`).
 * The adapter fails closed when that value is absent; it never infers a root
 * from its process working directory and never reuses a DSH identity.
 *
 * Storage is persistent: `VEYRA_HOME` (or the existing default) backs the host
 * runtime's Memory Server, so records survive MCP process restart for the same
 * Claude project root.
 */

import readline from 'node:readline'
import { isAbsolute } from 'node:path'
import { createClaudeHost } from './claude-workspace.mjs'

function convertParametersToInputSchema(parameters) {
  if (!parameters || typeof parameters !== 'object') {
    return { type: 'object', properties: {} }
  }
  const properties = {}
  const required = []
  for (const [key, param] of Object.entries(parameters)) {
    if (!param || typeof param !== 'object') {
      properties[key] = param
      continue
    }
    const { required: isRequired, ...rest } = param
    if (isRequired === true) {
      required.push(key)
    }
    properties[key] = rest
  }
  return {
    type: 'object',
    properties,
    ...(required.length > 0 ? { required } : {}),
  }
}
function failClosed(message) {
  const err = new Error(message)
  err.code = 'VEYRA_MCP_WORKSPACE_UNRESOLVED'
  return err
}

function buildMcpProjectRoot() {
  const raw = process.env.VEYRA_CLAUDE_PROJECT_DIR
  if (typeof raw !== 'string' || !raw.trim()) {
    throw failClosed('VEYRA_CLAUDE_PROJECT_DIR is not set: Claude Code project directory must be provided to the MCP server')
  }
  const trimmed = raw.trim()
  if (!isAbsolute(trimmed)) {
    throw failClosed(`VEYRA_CLAUDE_PROJECT_DIR must be an absolute path, got: ${trimmed}`)
  }
  return trimmed
}

let host = null
let hostError = null
let conversationId = null
let workspace = null
let cwd = null
let dispose = null

try {
  const projectRoot = buildMcpProjectRoot()
  const sessionId = process.env.VEYRA_CLAUDE_SESSION_ID || 'mcp-stdio-session'
  const claudeHost = createClaudeHost({
    projectRoot,
    sessionId,
    config: {},
    logger: {
      info: (msg) => process.stderr.write(`[veyra-mcp] ${msg}\n`),
      warn: (msg) => process.stderr.write(`[veyra-mcp] WARN: ${msg}\n`),
      error: (msg) => process.stderr.write(`[veyra-mcp] ERROR: ${msg}\n`),
    },
  })
  host = claudeHost.host
  conversationId = claudeHost.conversationId
  workspace = claudeHost.workspace
  cwd = claudeHost.cwd
  dispose = claudeHost.dispose
} catch (err) {
  hostError = err instanceof Error ? err : new Error(String(err))
}

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
  terminal: false
})

function sendResponse(id, result) {
  process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, result }) + '\n')
}

function sendError(id, code, message) {
  process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, error: { code, message } }) + '\n')
}

function handleUnresolved(id) {
  const err = hostError || failClosed('Claude workspace could not be resolved')
  sendError(id, -32603, err.message)
}

rl.on('line', async (line) => {
  if (!line.trim()) return
  let msg = null
  try {
    msg = JSON.parse(line)
    const { id, method, params } = msg

    if (method === 'initialize') {
      if (hostError) {
        sendError(id, -32603, hostError.message)
        return
      }
      sendResponse(id, {
        protocolVersion: '2024-11-05',
        capabilities: { tools: {}, resources: {} },
        serverInfo: { name: 'veyra-mcp', version: 'dev' }
      })
    } else if (method === 'notifications/initialized') {
      // no-op
    } else if (method === 'tools/list') {
      if (hostError) {
        handleUnresolved(id)
        return
      }
      const rawTools = host.tools.definitions()
      const tools = rawTools.map((t) => ({
        name: t.name,
        description: t.description,
        inputSchema: convertParametersToInputSchema(t.parameters),
      }))
      sendResponse(id, { tools })
    } else if (method === 'tools/call') {
      if (hostError) {
        handleUnresolved(id)
        return
      }
      const args = params?.arguments || {}
      const name = params?.name

      try {
        const result = await host.tools.execute(name, args, {
          conversationId: conversationId,
          workspace: workspace,
          cwd: cwd,
        })
        sendResponse(id, {
          content: [{ type: 'text', text: JSON.stringify(result, null, 2) }]
        })
      } catch (err) {
        sendError(id, -32603, err instanceof Error ? err.message : String(err))
      }
    } else if (id != null) {
      sendError(id, -32601, `Method not found: ${method}`)
    }
  } catch (err) {
    if (msg && msg.id != null) {
      sendError(msg.id, -32603, err instanceof Error ? err.message : String(err))
    }
  }
})

process.on('SIGTERM', () => {
  if (host) host.dispose()
  rl.close()
  process.exit(0)
})

process.on('SIGINT', () => {
  if (host) host.dispose()
  rl.close()
  process.exit(0)
})
