/**
 * Veyra Standalone UI Server
 * Serves Veyra Network Graph WebUI on http://127.0.0.1:19876
 */

import http from 'node:http'
import { handleVeyraHttp, WEBUI_PATH } from '../src/webui.mjs'
import { openEphemeralStore } from '../src/store.mjs'

const PORT = process.env.VEYRA_PORT || 19876
const HOST = process.env.VEYRA_HOST || '127.0.0.1'

const store = openEphemeralStore()
const runtime = {
  memoryServer: {
    resolver: {
      resolvePath: () => ({ ok: true, roomId: 'default', workspacePath: process.cwd() })
    }
  },
  fallbackCwd: process.cwd()
}

const server = http.createServer((req, res) => {
  // Normalize request URL if it root /
  if (req.url === '/') {
    res.writeHead(302, { Location: WEBUI_PATH })
    res.end()
    return
  }
  handleVeyraHttp(runtime, req, res)
})

server.listen(PORT, HOST, () => {
  console.log(`[veyra] Standalone WebUI server running at http://${HOST}:${PORT}${WEBUI_PATH}`)
})
