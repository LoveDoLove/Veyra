/**
 * Veyra Plugin CLI Manager (`veyra plugin install claude`, `veyra init`, `veyra index`, `veyra sync`, `veyra graph`)
 * Inspired by billion-context plugin installation architecture.
 */

import fs from 'node:fs'
import { resolve, join } from 'node:path'
import { homedir } from 'node:os'
import { openGraph } from '../scripts/open-graph.mjs'
import { openRoomStore } from './store.mjs'
import { remember } from './learn.mjs'
import { memoryHealth } from './health.mjs'
import { isCodeIntelligenceAvailable } from './cbm-bridge.mjs'

const veyraHome = process.env.VEYRA_HOME || process.env.DSH_HOME || join(homedir(), '.veyra')

export async function handlePluginCommand(args) {
  let action, target
  if (args[0] === 'plugin') {
    action = args[1]
    target = args[2]
  } else {
    action = args[0]
    target = args[1]
  }
  if (action === 'install' && target === 'claude') {
    installClaudePlugin()
  } else if (action === 'remove' && target === 'claude') {
    removeClaudePlugin()
  } else if (action === 'graph' || action === 'open') {
    await openGraph()
  } else if (action === 'init') {
    initWorkspace()
  } else if (action === 'index') {
    indexWorkspace()
  } else if (action === 'sync') {
    syncWorkspace()
  } else {
    console.log('Usage: veyra plugin install claude | veyra plugin remove claude | veyra graph | veyra init | veyra index | veyra sync')
  }
}

function initWorkspace() {
  const cwd = resolve(process.cwd())
  const roomId = 'w_' + Buffer.from(cwd).toString('hex').slice(0, 16)
  const store = openRoomStore(veyraHome, roomId)
  remember(store, {
    title: `Project Memory Baseline for ${cwd}`,
    body: `Initialized Veyra memory workspace for ${cwd} at roomId ${roomId}.`,
    kind: 'knowledge',
    authority: 'derived',
    validation: 'verified',
    projectId: roomId,
    scope: 'project',
    evidence: [{ path: 'package.json', note: 'Project root manifest' }]
  })
  console.log(`[veyra] Initialized project memory workspace successfully (roomId: ${roomId})`)
}

function indexWorkspace() {
  const cwd = resolve(process.cwd())
  const roomId = 'w_' + Buffer.from(cwd).toString('hex').slice(0, 16)
  const store = openRoomStore(veyraHome, roomId)
  const codeAvailable = isCodeIntelligenceAvailable()
  const health = memoryHealth(store)
  console.log(`[veyra] Index check complete:`)
  console.log(`  - Code Intelligence available: ${codeAvailable}`)
  console.log(`  - Memory health records count: ${health.total || 0}`)
}

function syncWorkspace() {
  const cwd = resolve(process.cwd())
  const roomId = 'w_' + Buffer.from(cwd).toString('hex').slice(0, 16)
  const store = openRoomStore(veyraHome, roomId)
  const health = memoryHealth(store)
  console.log(`[veyra] Workspace synchronized with current directory: ${cwd}`)
  console.log(`[veyra] Health summary — verified: ${health.verified || 0}, stale: ${health.stale || 0}, contradicted: ${health.contradicted || 0}`)
}

function installClaudePlugin() {
  const claudeConfigDir = process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude')
  const claudeJsonPath = join(homedir(), '.claude.json')
  const mcpServerPath = resolve(import.meta.dirname, 'mcp-server.mjs')

  fs.mkdirSync(claudeConfigDir, { recursive: true })

  // 1. Register MCP Server in ~/.claude.json
  let config = {}
  if (fs.existsSync(claudeJsonPath)) {
    try {
      // Backup pristine state
      fs.copyFileSync(claudeJsonPath, `${claudeJsonPath}.veyra-bak`)
      config = JSON.parse(fs.readFileSync(claudeJsonPath, 'utf8'))
    } catch (err) {
      console.warn('[veyra] Warning: could not parse ~/.claude.json, creating new.')
    }
  }

  config.mcpServers = config.mcpServers || {}
  config.mcpServers.veyra = {
    type: 'stdio',
    command: 'node',
    args: [mcpServerPath]
  }

  fs.writeFileSync(claudeJsonPath, JSON.stringify(config, null, 2), 'utf8')
  fs.writeFileSync(`${claudeJsonPath}.veyra-last`, JSON.stringify(config), 'utf8')

  console.log('[veyra] Successfully registered Veyra MCP server in Claude Code (~/.claude.json).')
  console.log(`[veyra] MCP Entry: node ${mcpServerPath}`)
}

function removeClaudePlugin() {
  const claudeJsonPath = join(homedir(), '.claude.json')
  if (fs.existsSync(claudeJsonPath)) {
    try {
      const config = JSON.parse(fs.readFileSync(claudeJsonPath, 'utf8'))
      if (config.mcpServers) {
        delete config.mcpServers.veyra
      }
      fs.writeFileSync(claudeJsonPath, JSON.stringify(config, null, 2), 'utf8')
      console.log('[veyra] Successfully removed Veyra MCP server from Claude Code configuration.')
    } catch (err) {
      console.error('[veyra] Error removing Veyra from ~/.claude.json:', err.message)
    }
  } else {
    console.log('[veyra] No ~/.claude.json found.')
  }
}

// Allow direct execution when run as a script or global shim
if (process.argv[1]) {
  try {
    const isMain = fs.realpathSync(process.argv[1]) === fs.realpathSync(import.meta.filename)
    if (isMain) {
      handlePluginCommand(process.argv.slice(2))
    }
  } catch {
    if (resolve(process.argv[1]) === resolve(import.meta.filename)) {
      handlePluginCommand(process.argv.slice(2))
    }
  }
}
