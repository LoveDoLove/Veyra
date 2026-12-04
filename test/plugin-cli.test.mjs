import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import fs from 'node:fs'
import { join } from 'node:path'
import { homedir } from 'node:os'
import { handlePluginCommand } from '../src/plugin-cli.mjs'

test('Veyra plugin CLI registers and removes Claude MCP configuration safely', async () => {
  const claudeJsonPath = join(homedir(), '.claude.json')
  const backupExists = fs.existsSync(claudeJsonPath)
  let backupContent = null
  if (backupExists) {
    backupContent = fs.readFileSync(claudeJsonPath, 'utf8')
  }

  try {
    // Test install with 'plugin' prefix
    await handlePluginCommand(['plugin', 'install', 'claude'])
    assert.ok(fs.existsSync(claudeJsonPath))
    const config = JSON.parse(fs.readFileSync(claudeJsonPath, 'utf8'))
    assert.ok(config.mcpServers?.veyra)
    assert.equal(config.mcpServers.veyra.type, 'stdio')
    assert.equal(config.mcpServers.veyra.command, 'node')

    // Test remove
    await handlePluginCommand(['plugin', 'remove', 'claude'])
    const configAfterRemove = JSON.parse(fs.readFileSync(claudeJsonPath, 'utf8'))
    assert.equal(configAfterRemove.mcpServers?.veyra, undefined)
  } finally {
    // Restore backup if existed
    if (backupExists && backupContent) {
      fs.writeFileSync(claudeJsonPath, backupContent, 'utf8')
    } else if (fs.existsSync(claudeJsonPath)) {
      try { fs.unlinkSync(claudeJsonPath) } catch {}
    }
  }
})
