/**
 * Veyra End-to-End Automated Test Script
 * Tests CLI plugin installation, ~/.claude.json configuration, MCP Stdio protocol handshake, tool execution, and cleanup.
 */

import fs from 'node:fs'
import { join, resolve } from 'node:path'
import { homedir } from 'node:os'
import { spawn } from 'node:child_process'
import readline from 'node:readline'
import { strict as assert } from 'node:assert'
import { handlePluginCommand } from '../src/plugin-cli.mjs'

async function runEndToEndTest() {
  console.log('[E2E] Starting Veyra End-to-End Automation Test...')

  const claudeJsonPath = join(homedir(), '.claude.json')
  const backupExists = fs.existsSync(claudeJsonPath)
  let backupContent = backupExists ? fs.readFileSync(claudeJsonPath, 'utf8') : null

  try {
    // Step 1: Install plugin via CLI command
    console.log('[E2E] Step 1: Running veyra plugin install claude...')
    await handlePluginCommand(['plugin', 'install', 'claude'])

    assert.ok(fs.existsSync(claudeJsonPath), '~/.claude.json should exist')
    const config = JSON.parse(fs.readFileSync(claudeJsonPath, 'utf8'))
    assert.ok(config.mcpServers?.veyra, 'veyra should be in mcpServers')
    assert.equal(config.mcpServers.veyra.type, 'stdio', 'veyra mcp type should be stdio')
    assert.equal(config.mcpServers.veyra.command, 'node')
    console.log('[E2E] Step 1 Passed: ~/.claude.json successfully updated with type: stdio.')

    // Step 2: Test MCP Stdio Server Handshake & Tool Execution
    console.log('[E2E] Step 2: Testing MCP Stdio handshake and tool execution...')
    const cp = spawn('node', [resolve('src/mcp-server.mjs')], {
      stdio: ['pipe', 'pipe', 'inherit']
    })

    const rl = readline.createInterface({ input: cp.stdout, terminal: false })
    const responses = []
    rl.on('line', (line) => {
      try { responses.push(JSON.parse(line)) } catch {}
    })

    // Send initialize
    cp.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }) + '\n')
    // Send tools/list
    cp.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} }) + '\n')
    // Send tools/call for veyra_recall
    cp.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'veyra_recall', arguments: { query: 'test' } } }) + '\n')

    await new Promise((r) => setTimeout(r, 500))
    cp.kill()

    assert.equal(responses.length, 3, 'Should receive 3 JSON-RPC responses')
    assert.equal(responses.find(r => r.id === 1).result.serverInfo.name, 'veyra-mcp')
    assert.ok(responses.find(r => r.id === 2).result.tools.length >= 12, 'Should list at least 12 Veyra tools')
    assert.ok(responses.find(r => r.id === 3).result.content[0].text, 'Should return tool execution text result')
    console.log('[E2E] Step 2 Passed: MCP Stdio protocol handshake and tool execution verified.')

    // Step 3: Remove plugin via CLI command
    console.log('[E2E] Step 3: Running veyra plugin remove claude...')
    await handlePluginCommand(['plugin', 'remove', 'claude'])
    const configAfter = JSON.parse(fs.readFileSync(claudeJsonPath, 'utf8'))
    assert.equal(configAfter.mcpServers?.veyra, undefined, 'veyra should be removed from mcpServers')
    console.log('[E2E] Step 3 Passed: Plugin successfully removed.')

    console.log('[E2E] All End-to-End Automation Tests Passed Successfully!')
  } finally {
    // Restore backup
    if (backupExists && backupContent) {
      fs.writeFileSync(claudeJsonPath, backupContent, 'utf8')
    } else if (fs.existsSync(claudeJsonPath)) {
      try { fs.unlinkSync(claudeJsonPath) } catch {}
    }
  }
}

runEndToEndTest().catch((err) => {
  console.error('[E2E] Test failed:', err)
  process.exit(1)
})
