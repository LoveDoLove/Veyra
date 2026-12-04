import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { spawn } from 'node:child_process'
import readline from 'node:readline'

test('Veyra MCP server fuzzer and concurrency stress test', async () => {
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

  // Bombard with 100 mixed valid, invalid, malformed, and unknown requests concurrently
  const payloads = [
    JSON.stringify({ jsonrpc: '2.0', id: 10, method: 'initialize', params: {} }),
    'malformed-json-payload-xyz',
    JSON.stringify({ jsonrpc: '2.0', id: 11, method: 'unknown/method', params: {} }),
    JSON.stringify({ jsonrpc: '2.0', id: 12, method: 'tools/call', params: { name: 'veyra_search', arguments: { query: 'test recall' } } }),
    JSON.stringify({ jsonrpc: '2.0', id: 13, method: 'tools/call', params: { name: 'veyra_remember', arguments: { content: 'fuzz memory entry' } } }),
    JSON.stringify({ jsonrpc: '2.0', id: 14, method: 'tools/call', params: { name: 'veyra_graph', arguments: { id: 'non-existent' } } }),
  ]

  for (let i = 0; i < 20; i++) {
    for (const p of payloads) {
      cp.stdin.write(p + '\n')
    }
  }

  // Wait for responses
  await new Promise((r) => setTimeout(r, 600))

  cp.kill()

  assert.ok(responses.length > 0, 'Should receive responses without crashing')
  const errorResponses = responses.filter(r => r.error)
  assert.ok(errorResponses.length > 0, 'Should handle invalid methods gracefully with JSON-RPC error objects')
})
