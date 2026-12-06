/**
 * The memory root must resolve identically in every entrypoint, so records
 * written by the MCP server are the ones the WebUI reads back.
 * Canonical precedence: config.home > $VEYRA_HOME > $DSH_HOME/veyra > ~/.dsh/veyra.
 */
import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import net from 'node:net'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { resolveVeyraHome } from '../src/ids.mjs'

const repoRoot = fileURLToPath(new URL('..', import.meta.url))

async function freePort() {
  return await new Promise((resolvePort, reject) => {
    const srv = net.createServer()
    srv.unref()
    srv.on('error', reject)
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address()
      srv.close(() => resolvePort(port))
    })
  })
}

function startServeUi(env) {
  const child = spawn(process.execPath, [join(repoRoot, 'scripts', 'serve-ui.mjs')], {
    cwd: repoRoot,
    stdio: ['ignore', 'ignore', 'pipe'],
    env,
  })
  let stderr = ''
  child.stderr.setEncoding('utf8')
  child.stderr.on('data', (chunk) => { stderr += chunk })
  const exited = new Promise((resolveExit) => {
    child.once('exit', (code, signal) => resolveExit({ code, signal }))
  })
  return { child, exited, stderr: () => stderr }
}

/** Run `veyra plugin <action>` in a child so its storage root is isolated. */
async function runPluginCli(cwd, env, action = 'init') {
  const entry = pathToFileURL(join(repoRoot, 'src', 'plugin-cli.mjs')).href
  const script = `import(${JSON.stringify(entry)})
    .then((m) => m.handlePluginCommand([${JSON.stringify(action)}]))
    .catch((err) => { console.error(err); process.exit(1) })`
  const child = spawn(process.execPath, ['-e', script], {
    cwd,
    stdio: ['ignore', 'ignore', 'pipe'],
    env,
  })
  let stderr = ''
  child.stderr.setEncoding('utf8')
  child.stderr.on('data', (chunk) => { stderr += chunk })
  const code = await new Promise((resolveExit) => child.once('exit', (exitCode) => resolveExit(exitCode)))
  return { code, stderr }
}

async function stopServeUi(server) {
  if (server.child.exitCode === null && server.child.signalCode === null) {
    server.child.kill('SIGKILL')
  }
  await server.exited
}

function isolatedEnv({ home, port, dsh = null, veyra = null }) {
  const env = { ...process.env, HOME: home, VEYRA_PORT: String(port) }
  delete env.DSH_HOME
  delete env.VEYRA_HOME
  if (dsh) env.DSH_HOME = dsh
  if (veyra) env.VEYRA_HOME = veyra
  return env
}

async function fetchGraph(server, port, projectDir) {
  const url = `http://127.0.0.1:${port}/veyra/graph?cwd=${encodeURIComponent(projectDir)}`
  const deadline = Date.now() + 20_000
  let lastError = 'no response'
  while (Date.now() < deadline) {
    if (server.child.exitCode !== null || server.child.signalCode !== null) {
      throw new Error(`serve-ui exited before answering: ${JSON.stringify(await server.exited)}\n${server.stderr()}`)
    }
    try {
      const res = await fetch(url)
      return await res.json()
    } catch (err) {
      lastError = err.message
      await new Promise((r) => setTimeout(r, 100))
    }
  }
  throw new Error(`serve-ui did not answer at ${url}: ${lastError}\n${server.stderr()}`)
}

function roomDbs(veyraHome) {
  const rooms = join(veyraHome, 'rooms')
  if (!fs.existsSync(rooms)) return []
  return fs.readdirSync(rooms)
    .map((room) => join(rooms, room, 'memory.db'))
    .filter((file) => fs.existsSync(file))
}

/** Start serve-ui against an isolated HOME/DSH_HOME, fetch the graph, stop it. */
async function graphUnder(tmp, { dsh = null, veyra = null } = {}) {
  const home = join(tmp, 'home')
  const projectDir = join(tmp, 'workspace')
  fs.mkdirSync(home, { recursive: true })
  fs.mkdirSync(projectDir, { recursive: true })
  const port = await freePort()
  const server = startServeUi(isolatedEnv({ home, port, dsh, veyra }))
  try {
    return await fetchGraph(server, port, projectDir)
  } finally {
    await stopServeUi(server)
  }
}

function withTmp(fn) {
  const tmp = fs.mkdtempSync(join(tmpdir(), 'veyra-storage-root-'))
  return Promise.resolve()
    .then(() => fn(tmp))
    .finally(() => fs.rmSync(tmp, { recursive: true, force: true }))
}

test('serve-ui defaults the root to $HOME/.dsh/veyra, not $HOME/.veyra', async () => {
  await withTmp(async (tmp) => {
    const body = await graphUnder(tmp)
    assert.equal(body.ok, true)
    const home = join(tmp, 'home')
    assert.ok(roomDbs(join(home, '.dsh', 'veyra')).length > 0, 'expected $HOME/.dsh/veyra/rooms/*/memory.db')
    assert.equal(fs.existsSync(join(home, '.veyra')), false, '$HOME/.veyra must not be read or created')
  })
})

test('serve-ui appends the veyra segment under a custom DSH_HOME', async () => {
  await withTmp(async (tmp) => {
    const dsh = join(tmp, 'dsh')
    const body = await graphUnder(tmp, { dsh })
    assert.equal(body.ok, true)
    assert.ok(roomDbs(join(dsh, 'veyra')).length > 0, 'expected $DSH_HOME/veyra/rooms/*/memory.db')
  })
})

test('serve-ui lets VEYRA_HOME win over DSH_HOME', async () => {
  await withTmp(async (tmp) => {
    const dsh = join(tmp, 'dsh')
    const veyra = join(tmp, 'custom-veyra')
    const body = await graphUnder(tmp, { dsh, veyra })
    assert.equal(body.ok, true)
    assert.ok(roomDbs(veyra).length > 0, 'expected VEYRA_HOME/rooms/*/memory.db')
    assert.equal(fs.existsSync(join(dsh, 'veyra')), false, 'DSH_HOME must be ignored when VEYRA_HOME is set')
  })
})

test('resolveVeyraHome applies config.home > VEYRA_HOME > DSH_HOME/veyra', () => {
  const env = { VEYRA_HOME: '/tmp/env-veyra', DSH_HOME: '/tmp/env-dsh' }
  assert.equal(resolveVeyraHome({ home: '/tmp/config-home' }, env), resolve('/tmp/config-home'))
  assert.equal(resolveVeyraHome({}, env), resolve('/tmp/env-veyra'))
  assert.equal(resolveVeyraHome({}, { DSH_HOME: '/tmp/env-dsh' }), join(resolve('/tmp/env-dsh'), 'veyra'))
})

test('plugin cli init writes under $DSH_HOME/veyra, not ~/.veyra', async () => {
  await withTmp(async (tmp) => {
    const home = join(tmp, 'home')
    const dsh = join(tmp, 'dsh')
    const projectDir = join(tmp, 'workspace')
    fs.mkdirSync(home, { recursive: true })
    fs.mkdirSync(projectDir, { recursive: true })
    const { code, stderr } = await runPluginCli(projectDir, isolatedEnv({ home, port: 0, dsh }))
    assert.equal(code, 0, `plugin cli init failed: ${stderr}`)
    assert.ok(roomDbs(join(dsh, 'veyra')).length > 0, 'expected $DSH_HOME/veyra/rooms/*/memory.db')
    assert.equal(fs.existsSync(join(home, '.veyra')), false, '$HOME/.veyra must not be read or created')
  })
})

test('no entrypoint hardcodes a .veyra storage default', () => {
  const offenders = []
  for (const dir of ['scripts', 'src']) {
    for (const name of fs.readdirSync(join(repoRoot, dir))) {
      if (!name.endsWith('.mjs')) continue
      const file = join(repoRoot, dir, name)
      if (/['"`]\.veyra['"`]/.test(fs.readFileSync(file, 'utf8'))) offenders.push(file)
    }
  }
  assert.deepEqual(offenders, [], 'resolve the root through resolveVeyraHome instead')
})
