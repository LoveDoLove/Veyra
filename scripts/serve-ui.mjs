/**
 * Veyra Standalone UI Server
 * Serves Veyra Network Graph WebUI on http://127.0.0.1:19876
 */

import http from 'node:http'
import { handleVeyraHttp, WEBUI_PATH } from '../src/webui.mjs'
import { createClaudeHost } from '../src/claude-workspace.mjs'
import { resolve } from 'node:path'
import { homedir } from 'node:os'
import { join } from 'node:path'

const PORT = process.env.VEYRA_PORT || 19876
const HOST = process.env.VEYRA_HOST || '127.0.0.1'
const VEYRA_HOME = process.env.VEYRA_HOME || process.env.DSH_HOME || join(homedir(), '.veyra')

// Create a shared runtime config for the HTTP handler
const baseConfig = { home: VEYRA_HOME }
const baseLogger = {
  info: (msg) => process.stderr.write(`[veyra-graph] ${msg}\n`),
  warn: (msg) => process.stderr.write(`[veyra-graph] WARN: ${msg}\n`),
  error: (msg) => process.stderr.write(`[veyra-graph] ERROR: ${msg}\n`),
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || '127.0.0.1'}`)

  // Landing page redirects to add cwd if missing
  if (url.pathname === WEBUI_PATH && !url.searchParams.has('cwd')) {
    url.searchParams.set('cwd', process.cwd())
    res.writeHead(302, { Location: url.pathname + url.search })
    res.end()
    return
  }

  // Extract cwd from query (required for workspace-scoped graph)
  const rawCwd = url.searchParams.get('cwd')
  if (!rawCwd || typeof rawCwd !== 'string' || !rawCwd.trim()) {
    // For /veyra/workspaces we allow missing cwd (registry metadata only)
    if (url.pathname === `${WEBUI_PATH}/workspaces`) {
      // Create a minimal runtime with no workspace to serve workspace list
      const runtime = {
        memoryServer: null,
        fallbackCwd: process.cwd(),
      }
      handleVeyraHttp(runtime, req, res)
      return
    }
    // All other graph endpoints require explicit cwd - fail closed
    res.writeHead(409, { 'content-type': 'application/json; charset=utf-8' })
    res.end(JSON.stringify({
      ok: false,
      error: 'Workspace context unavailable. Open the Network Graph from an active workspace session.',
      code: 'WORKSPACE_CONTEXT_UNAVAILABLE',
      view: 'unavailable',
      center: null,
      nodes: [],
      edges: [],
      unresolved: [],
    }))
    return
  }

  const cwd = resolve(rawCwd.trim())

  // Create a per-request Claude host for this workspace
  const sessionId = `graph-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  const claudeHost = createClaudeHost({
    projectRoot: cwd,
    sessionId,
    config: baseConfig,
    logger: baseLogger,
  })

  const runtime = {
    memoryServer: claudeHost.host.runtime.memoryServer,
    fallbackCwd: cwd,
  }

  // Ensure cwd is passed to the handler
  url.searchParams.set('cwd', cwd)
  req.url = url.pathname + url.search

  try {
    await handleVeyraHttp(runtime, req, res)
  } finally {
    // Clean up the per-request host
    claudeHost.dispose()
  }
})

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    process.exit(0)
  } else {
    console.error('[veyra] UI server error:', err)
  }
})

server.listen(PORT, HOST, () => {
  console.log(`[veyra] Standalone WebUI server running at http://${HOST}:${PORT}${WEBUI_PATH}?cwd=${encodeURIComponent(process.cwd())}`)
})
