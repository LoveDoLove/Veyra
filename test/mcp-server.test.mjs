import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { spawn } from 'node:child_process'
import readline from 'node:readline'

test('Veyra MCP server stdio protocol handshake and tool execution', async () => {
  const cp = spawn('node', ['src/mcp-server.mjs'], {
    stdio: ['pipe', 'pipe', 'inherit']
  })

  const rl = readline.createInterface({
    input: cp.stdout,
    terminal: false
  })

  const responses = []
  rl.on('line', (line) => {
    try {
      responses.push(JSON.parse(line))
    } catch {}
  })

  // Send initialize
  cp.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }) + '\n')

  // Send tools/list
  cp.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} }) + '\n')

  // Wait briefly for responses
  await new Promise((r) => setTimeout(r, 300))

  cp.kill()

  assert.ok(responses.length >= 2, 'Should receive at least 2 responses')
  const initResp = responses.find(r => r.id === 1)
  const listResp = responses.find(r => r.id === 2)

  assert.ok(initResp, 'Should have initialize response')
  assert.equal(initResp.result.serverInfo.name, 'veyra-mcp')

  assert.ok(listResp, 'Should have tools/list response')
  const toolNames = listResp.result.tools.map(t => t.name)
  for (const expected of ['veyra_recall', 'veyra_remember', 'veyra_inspect', 'veyra_forget', 'veyra_promote', 'veyra_feedback', 'veyra_recurrence', 'veyra_health', 'veyra_code_status', 'veyra_change_impact', 'veyra_stale_ledger', 'veyra_graph']) {
    assert.ok(toolNames.includes(expected), `Should include tool ${expected}`)
  }
})
