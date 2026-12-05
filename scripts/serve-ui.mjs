/**
 * Veyra Standalone UI Server
 * Serves Veyra Network Graph WebUI on http://127.0.0.1:19876
 */

import http from 'node:http'
import { handleVeyraHttp, WEBUI_PATH } from '../src/webui.mjs'
import { openCentralStore, openRoomStore } from '../src/store.mjs'
import { resolve } from 'node:path'
import { homedir } from 'node:os'
import { join } from 'node:path'

const PORT = process.env.VEYRA_PORT || 19876
const HOST = process.env.VEYRA_HOST || '127.0.0.1'
const VEYRA_HOME = process.env.VEYRA_HOME || process.env.DSH_HOME || join(homedir(), '.veyra')

const runtime = {
  memoryServer: {
    storesForPath(cwd) {
      const targetCwd = cwd ? resolve(cwd) : process.cwd()
      const roomId = 'w_' + Buffer.from(targetCwd).toString('hex').slice(0, 16)
      try {
        const projectStore = openRoomStore(VEYRA_HOME, roomId)
        const reusableStore = openCentralStore(VEYRA_HOME)
        return {
          ok: true,
          cwd: targetCwd,
          projectId: roomId,
          projectStore,
          reusableStore,
        }
      } catch (err) {
        return { ok: false, reason: err.message }
      }
    },
    resolver: {
      resolvePath: (cwd) => ({ ok: true, roomId: 'default', workspacePath: cwd || process.cwd() })
    }
  },
  fallbackCwd: process.cwd()
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || '127.0.0.1'}`)

  if (url.pathname === WEBUI_PATH && !url.searchParams.has('cwd')) {
    url.searchParams.set('cwd', process.cwd())
    res.writeHead(302, { Location: url.pathname + url.search })
    res.end()
    return
  }

  if (!url.searchParams.has('cwd')) {
    url.searchParams.set('cwd', process.cwd())
  }
  req.url = url.pathname + url.search

  handleVeyraHttp(runtime, req, res)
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
