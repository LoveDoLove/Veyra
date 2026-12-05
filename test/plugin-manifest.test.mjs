import test from 'node:test'
import assert from 'node:assert'
import fs from 'node:fs'
import path from 'node:path'

test('Claude Plugin manifests are valid JSON and reference correct files', () => {
  const pluginJsonPath = path.resolve(import.meta.dirname, '../.claude-plugin/plugin.json')
  const mcpJsonPath = path.resolve(import.meta.dirname, '../.claude-plugin/.mcp.json')
  const marketplaceJsonPath = path.resolve(import.meta.dirname, '../.claude-plugin/marketplace.json')
  const hooksJsonPath = path.resolve(import.meta.dirname, '../hooks/hooks.json')

  assert.ok(fs.existsSync(pluginJsonPath), '.claude-plugin/plugin.json exists')
  assert.ok(fs.existsSync(mcpJsonPath), '.claude-plugin/.mcp.json exists')
  assert.ok(fs.existsSync(marketplaceJsonPath), '.claude-plugin/marketplace.json exists')
  assert.ok(fs.existsSync(hooksJsonPath), 'hooks/hooks.json exists')

  const pluginContent = JSON.parse(fs.readFileSync(pluginJsonPath, 'utf8'))
  assert.strictEqual(pluginContent.name, 'veyra')
  assert.ok(pluginContent.description, 'plugin has description')

  const mcpContent = JSON.parse(fs.readFileSync(mcpJsonPath, 'utf8'))
  assert.ok(mcpContent.mcpServers?.veyra, 'mcpServers.veyra is defined')
  assert.strictEqual(mcpContent.mcpServers.veyra.type, 'stdio')
  assert.strictEqual(mcpContent.mcpServers.veyra.command, 'node')

  const serverPath = path.resolve(import.meta.dirname, '..', mcpContent.mcpServers.veyra.args[0])
  assert.ok(fs.existsSync(serverPath), 'MCP server entry file exists')

  const marketplaceContent = JSON.parse(fs.readFileSync(marketplaceJsonPath, 'utf8'))
  assert.strictEqual(marketplaceContent.name, 'veyra')
  assert.ok(Array.isArray(marketplaceContent.plugins), 'marketplace plugins is array')
  assert.strictEqual(marketplaceContent.plugins[0].name, 'veyra')

  const hooksContent = JSON.parse(fs.readFileSync(hooksJsonPath, 'utf8'))
  assert.ok(hooksContent.hooks?.SessionStart, 'hooks.hooks.SessionStart is defined')
})
