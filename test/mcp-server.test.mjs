import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import readline from 'node:readline'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

/**
 * Veyra MCP server stdio tests.
 *
 * Spawns `node src/mcp-server.mjs` as a real subprocess and speaks JSON-RPC
 * over stdio. Uses `VEYRA_CLAUDE_PROJECT_DIR` (mapped from CLAUDE_PROJECT_DIR
 * in .mcp.json) to give the server an authoritative Claude project root, and
 * `VEYRA_HOME` on a temp dir so persistence is observable without touching the
 * real home directory.
 *
 * Replaces the previous fixed-300ms sleep with bounded response waiting:
 * each request sends once, then polls for up to ~5s for a matching response id.
 */

const TIMEOUT_MS = 5000
const POLL_MS = 20

function waitForResponse(responses, rl, cp, id, deadlineMs = TIMEOUT_MS) {
  return new Promise((resolve, reject) => {
    const deadline = Date.now() + deadlineMs
    const timer = setInterval(() => {
      if (Date.now() > deadline) {
        clearInterval(timer)
        reject(new Error(`Timed out waiting for response id ${id}`))
        return
      }
      const match = responses.find((r) => r.id === id)
      if (match) {
        clearInterval(timer)
        resolve(match)
      }
    }, POLL_MS)
    cp.once('exit', () => {
      clearInterval(timer)
      reject(new Error(`MCP process exited before response id ${id}`))
    })
  })
}

function startMcpServer(projectRoot, veyraHome) {
  const responses = []
  const cp = spawn('node', ['src/mcp-server.mjs'], {
    stdio: ['pipe', 'pipe', 'pipe'],
    env: {
      ...process.env,
      VEYRA_CLAUDE_PROJECT_DIR: projectRoot,
      VEYRA_HOME: veyraHome,
    },
  })

  const rl = readline.createInterface({ input: cp.stdout, terminal: false })
  rl.on('line', (line) => {
    try {
      responses.push(JSON.parse(line))
    } catch { /* ignore non-JSON lines */ }
  })

  // Surface stderr as test failures so MCP errors are visible.
  let stderr = ''
  cp.stderr.on('data', (chunk) => { stderr += chunk.toString() })
  cp.on('exit', (code) => {
    if (code !== 0) {
      // eslint-disable-next-line no-console
      console.error(`MCP server exited code ${code}; stderr: ${stderr}`)
    }
  })

  return { cp, rl, responses, stderr: () => stderr }
}

async function rpc(ctx, method, params = {}, id) {
  return new Promise((resolve, reject) => {
    ctx.responses.length = 0 // clear prior responses for this request
    ctx.cp.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n')
    waitForResponse(ctx.responses, ctx.rl, ctx.cp, id).then(resolve).catch(reject)
  })
}

test('MCP initialize returns server info and tools/list exposes all 12 core tools', async () => {
  const projectRoot = mkdtempSync(join(tmpdir(), 'veyra-mcp-init-'))
  const veyraHome = mkdtempSync(join(tmpdir(), 'veyra-mcp-home-init-'))
  console.error('[DEBUG] projectRoot:', projectRoot)
  console.error('[DEBUG] veyraHome:', veyraHome)
  let ctx = null
  try {
    ctx = startMcpServer(projectRoot, veyraHome)
    console.error('[DEBUG] STARTED MCP')

    const initResp = await rpc(ctx, 'initialize', {}, 1)
    console.error('[DEBUG] INIT RESP:', JSON.stringify(initResp).slice(0, 80))
    assert.equal(initResp.result.serverInfo.name, 'veyra-mcp')
    assert.equal(initResp.result.protocolVersion, '2024-11-05')

    const listResp = await rpc(ctx, 'tools/list', {}, 2)
    console.error('[DEBUG] LIST RESP:', JSON.stringify(listResp).slice(0, 80))
    console.error('[DEBUG] listResp has error:', !!listResp.error)
    if (listResp.error) {
      console.error('[DEBUG] listResp.error:', JSON.stringify(listResp.error))
    }
    const toolNames = listResp.result.tools.map((t) => t.name)
    console.error('[DEBUG] toolNames:', toolNames)
    for (const tool of listResp.result.tools) {
      assert.ok(tool.inputSchema, `Tool ${tool.name} should have inputSchema`)
      assert.equal(tool.inputSchema.type, 'object', `Tool ${tool.name} inputSchema.type should be object`)
      assert.ok(tool.inputSchema.properties, `Tool ${tool.name} inputSchema should have properties`)
    }

    for (const expected of [
      'veyra_recall',
      'veyra_remember',
      'veyra_inspect',
      'veyra_forget',
      'veyra_promote',
      'veyra_feedback',
      'veyra_recurrence',
      'veyra_health',
      'veyra_code_status',
      'veyra_change_impact',
      'veyra_stale_ledger',
      'veyra_graph',
    ]) {
      const found = toolNames.includes(expected)
      console.error('[DEBUG] checking', expected, 'found:', found)
      assert.ok(found, `Should include tool ${expected}`)
    }
    console.error('[DEBUG] TEST PASSED - returning')
    return 'success'
  } catch (err) {
    console.error('[DEBUG] TEST ERROR:', err)
    throw err
  } finally {
    console.error('[DEBUG] CLEANUP')
    if (ctx) ctx.cp.kill('SIGTERM')
    await new Promise(r => setTimeout(r, 100))
    rmSync(projectRoot, { recursive: true, force: true })
    rmSync(veyraHome, { recursive: true, force: true })
  }
})

test('MCP tools/call executes veyra_remember then veyra_recall through core harness', async () => {
  const projectRoot = mkdtempSync(join(tmpdir(), 'veyra-mcp-exec-'))
  const veyraHome = mkdtempSync(join(tmpdir(), 'veyra-mcp-home-exec-'))
  let ctx = null
  try {
    ctx = startMcpServer(projectRoot, veyraHome)
    await rpc(ctx, 'initialize', {}, 1)

    // Remember a record through MCP.
    const rememberResp = await rpc(
      ctx,
      'tools/call',
      {
        name: 'veyra_remember',
        arguments: {
          title: 'MCP test memory',
          body: 'Remember this across MCP restart for project root ' + projectRoot,
          kind: 'fact',
          scope: 'project',
          evidence: ['mcp-test'],
        },
      },
      2
    )
    console.error('[DEBUG] rememberResp:', JSON.stringify(rememberResp).slice(0, 500))
    assert.ok(rememberResp.result, 'veyra_remember should return a result: ' + JSON.stringify(rememberResp))
    assert.ok(!rememberResp.error, 'veyra_remember should not error: ' + JSON.stringify(rememberResp.error))

    // Recall it back.
    const recallResp = await rpc(
      ctx,
      'tools/call',
      {
        name: 'veyra_recall',
        arguments: { query: 'MCP test memory', limit: 5 },
      },
      3
    )
    console.error('[DEBUG] recallResp:', JSON.stringify(recallResp).slice(0, 500))
    assert.ok(recallResp.result, 'veyra_recall should return a result')
    assert.ok(!recallResp.error, 'veyra_recall should not error: ' + JSON.stringify(recallResp.error))

    const body = JSON.stringify(recallResp.result)
    assert.ok(body.includes('MCP test memory'), 'Recall should surface the remembered record')
  } finally {
    if (ctx) ctx.cp.kill('SIGTERM')
    await new Promise(r => setTimeout(r, 100))
    rmSync(projectRoot, { recursive: true, force: true })
    rmSync(veyraHome, { recursive: true, force: true })
  }
})

test('MCP memory persists across process restart for the same project root', async () => {
  const projectRoot = mkdtempSync(join(tmpdir(), 'veyra-mcp-persist-'))
  const veyraHome = mkdtempSync(join(tmpdir(), 'veyra-mcp-home-persist-'))
  try {
    // Process 1: remember a record.
    let ctx1 = startMcpServer(projectRoot, veyraHome)
    await rpc(ctx1, 'initialize', {}, 1)
    await rpc(
      ctx1,
      'tools/call',
      {
        name: 'veyra_remember',
        arguments: {
          title: 'Persistence seed',
          body: 'This record must survive MCP process restart',
          kind: 'fact',
          scope: 'project',
          evidence: ['mcp-persist-test'],
        },
      },
      2
    )
    ctx1.cp.kill('SIGTERM')
    await new Promise(r => setTimeout(r, 100))

    // Process 2: recall the record written by process 1.
    let ctx2 = startMcpServer(projectRoot, veyraHome)
    try {
      await rpc(ctx2, 'initialize', {}, 3)
      const recallResp = await rpc(
        ctx2,
        'tools/call',
        { name: 'veyra_recall', arguments: { query: 'Persistence seed', limit: 5 } },
        4
      )
      assert.ok(!recallResp.error, 'Recall after restart should not error: ' + JSON.stringify(recallResp.error))
      const body = JSON.stringify(recallResp.result)
      assert.ok(body.includes('Persistence seed'), 'Record should persist across MCP restart')
    } finally {
      ctx2.cp.kill('SIGTERM')
      await new Promise(r => setTimeout(r, 100))
    }
  } finally {
    rmSync(projectRoot, { recursive: true, force: true })
    rmSync(veyraHome, { recursive: true, force: true })
  }
})

test('MCP fails closed when VEYRA_CLAUDE_PROJECT_DIR is not set', async () => {
  const veyraHome = mkdtempSync(join(tmpdir(), 'veyra-mcp-home-noroot-'))
  const cp = spawn('node', ['src/mcp-server.mjs'], {
    stdio: ['pipe', 'pipe', 'pipe'],
    env: {
      ...process.env,
      // Deliberately omit VEYRA_CLAUDE_PROJECT_DIR
      VEYRA_HOME: veyraHome,
    },
  })
  const responses = []
  const rl = readline.createInterface({ input: cp.stdout, terminal: false })
  rl.on('line', (line) => {
    try { responses.push(JSON.parse(line)) } catch { /* ignore */ }
  })

  try {
    cp.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }) + '\n')
    const initResp = await waitForResponse(responses, rl, cp, 1)
    // initialize may still respond (no workspace needed), but tools/list should fail closed.
    cp.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} }) + '\n')
    const listResp = await waitForResponse(responses, rl, cp, 2)
    assert.ok(listResp.error, 'tools/list should error when workspace is unresolved')
    assert.equal(listResp.error.code, -32603)
  } finally {
    cp.kill('SIGTERM')
    await new Promise(r => setTimeout(r, 100))
    rmSync(veyraHome, { recursive: true, force: true })
  }
})

test('MCP rejects non-absolute VEYRA_CLAUDE_PROJECT_DIR', async () => {
  const veyraHome = mkdtempSync(join(tmpdir(), 'veyra-mcp-home-rel-'))
  const cp = spawn('node', ['src/mcp-server.mjs'], {
    stdio: ['pipe', 'pipe', 'pipe'],
    env: {
      ...process.env,
      VEYRA_CLAUDE_PROJECT_DIR: './relative/path',
      VEYRA_HOME: veyraHome,
    },
  })
  const responses = []
  const rl = readline.createInterface({ input: cp.stdout, terminal: false })
  rl.on('line', (line) => {
    try { responses.push(JSON.parse(line)) } catch { /* ignore */ }
  })

  try {
    cp.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }) + '\n')
    await waitForResponse(responses, rl, cp, 1)
    cp.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} }) + '\n')
    const listResp = await waitForResponse(responses, rl, cp, 2)
    assert.ok(listResp.error, 'tools/list should error for non-absolute project root')
  } finally {
    cp.kill('SIGTERM')
    await new Promise(r => setTimeout(r, 100))
    rmSync(veyraHome, { recursive: true, force: true })
  }
})
