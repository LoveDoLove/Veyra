/**
 * Seed sample memories into Veyra workspace store for Network Graph visualization.
 */

import { openRoomStore } from '../src/store.mjs'
import { remember } from '../src/learn.mjs'
import { resolve } from 'node:path'
import { homedir } from 'node:os'
import { join } from 'node:path'

const veyraHome = process.env.VEYRA_HOME || join(homedir(), '.veyra')
const cwd = resolve(process.cwd())
const roomId = 'w_' + Buffer.from(cwd).toString('hex').slice(0, 16)
const store = openRoomStore(veyraHome, roomId)

remember(store, {
  title: 'Veyra v0.8.11 Claude Code MCP Server Integration',
  body: 'Veyra v0.8.11 adds native Model Context Protocol (MCP) Stdio server in src/mcp-server.mjs exposing all 12 core Veyra engineering intelligence tools.',
  kind: 'memory',
  authority: 'derived',
  validation: 'verified',
  projectId: roomId,
  scope: 'project',
  evidence: [{ path: 'src/mcp-server.mjs', note: 'MCP Stdio protocol implementation' }]
})

remember(store, {
  title: 'Global CLI Plugin Manager and veyra graph',
  body: 'Veyra provides veyra plugin install claude and veyra graph / veyra-graph to manage Claude Code configuration and launch the standalone WebUI on port 19876.',
  kind: 'memory',
  authority: 'derived',
  validation: 'verified',
  projectId: roomId,
  scope: 'project',
  evidence: [{ path: 'src/plugin-cli.mjs', note: 'CLI plugin manager' }, { path: 'scripts/open-graph.mjs', note: 'Network graph launcher' }]
})

console.log('[veyra] Seeded workspace memory successfully for roomId:', roomId)
