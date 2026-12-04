/**
 * Veyra Open Network Graph CLI helper
 * Starts standalone UI server if needed and opens browser.
 */

import http from 'node:http'
import { spawn } from 'node:child_process'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { dirname } from 'node:path'

const __dirname = dirname(fileURLToPath(import.meta.url))
const PORT = 19876
const URL = `http://127.0.0.1:${PORT}/veyra?cwd=${encodeURIComponent(process.cwd())}`

function checkServer() {
  return new Promise((resolve) => {
    const req = http.get(`http://127.0.0.1:${PORT}/veyra/workspaces`, (res) => {
      resolve(res.statusCode === 200)
      res.resume()
    })
    req.on('error', () => resolve(false))
    req.setTimeout(500, () => {
      req.destroy()
      resolve(false)
    })
  })
}

export async function openGraph() {
  const running = await checkServer()
  if (!running) {
    console.log('[veyra] Starting standalone Network Graph server...')
    const serverPath = join(__dirname, 'serve-ui.mjs')
    const cp = spawn('node', [serverPath], {
      detached: true,
      stdio: 'ignore'
    })
    cp.unref()
    await new Promise((r) => setTimeout(r, 800))
  }

  console.log(`[veyra] Opening Network Graph: ${URL}`)

  const platform = process.platform
  let opener = 'xdg-open'
  if (platform === 'darwin') opener = 'open'
  else if (platform === 'win32') opener = 'start'

  try {
    spawn(opener, [URL], { detached: true, stdio: 'ignore' }).unref()
  } catch {
    console.log(`[veyra] Please open this URL in your browser:\n  ${URL}`)
  }
}

if (process.argv[1]) {
  try {
    if (fileURLToPath(import.meta.url) === resolvePathOrReal(process.argv[1])) {
      openGraph().catch((err) => {
        console.error('[veyra] Error opening graph:', err.message)
        process.exit(1)
      })
    }
  } catch {
    // fallback execution
  }
}

function resolvePathOrReal(p) {
  try { return fs.realpathSync(p) } catch { return p }
}
