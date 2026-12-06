/**
 * Veyra Open Network Graph CLI helper
 * Starts standalone UI server if needed and opens browser.
 */

import http from 'node:http'
import { spawn } from 'node:child_process'
import { realpathSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { dirname } from 'node:path'

const __dirname = dirname(fileURLToPath(import.meta.url))
const PORT = process.env.VEYRA_PORT || 19876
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

  // The URL above is the report a headless caller needs; a failed opener must
  // not crash the CLI or repeat it.
  const failOpener = () => console.log('[veyra] Could not launch a browser. Open the URL above.')
  try {
    const child = spawn(opener, [URL], { detached: true, stdio: 'ignore' })
    child.on('error', failOpener)
    child.unref()
  } catch {
    failOpener()
  }
}

export function isDirectInvocation(argv1) {
  if (!argv1) return false
  return fileURLToPath(import.meta.url) === realpathSync(argv1)
}

if (process.argv[1]) {
  let direct = false
  try {
    direct = isDirectInvocation(process.argv[1])
  } catch (err) {
    // Entry detection must never break `veyra graph`, which imports this
    // module. Surface the failure instead of swallowing it — except when
    // argv[1] does not exist at all (`node -e`, spawned helpers): that
    // simply means we are not the entry script.
    if (err?.code !== 'ENOENT') {
      console.error('[veyra] Entry detection failed:', err.message)
    }
  }
  if (direct) {
    openGraph().catch((err) => {
      console.error('[veyra] Error opening graph:', err.message)
      process.exit(1)
    })
  }
}
