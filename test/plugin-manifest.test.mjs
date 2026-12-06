import test from 'node:test'
import assert from 'node:assert'
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'

test('Claude Plugin manifests are valid JSON and reference correct files', () => {
  const pluginRoot = path.resolve(import.meta.dirname, '..')
  const pluginJsonPath = path.join(pluginRoot, '.claude-plugin/plugin.json')
  const mcpJsonPath = path.join(pluginRoot, '.mcp.json')
  const marketplaceJsonPath = path.join(pluginRoot, '.claude-plugin/marketplace.json')
  const hooksJsonPath = path.join(pluginRoot, 'hooks/hooks.json')
  const packageJsonPath = path.join(pluginRoot, 'package.json')

  assert.ok(fs.existsSync(pluginJsonPath), '.claude-plugin/plugin.json exists')
  assert.ok(fs.existsSync(mcpJsonPath), 'plugin-root .mcp.json exists')
  assert.ok(fs.existsSync(marketplaceJsonPath), '.claude-plugin/marketplace.json exists')
  assert.ok(fs.existsSync(hooksJsonPath), 'hooks/hooks.json exists')
  assert.ok(fs.existsSync(path.join(pluginRoot, 'commands/graph.md')), 'commands/graph.md exists')

  const pluginContent = JSON.parse(fs.readFileSync(pluginJsonPath, 'utf8'))
  assert.strictEqual(pluginContent.name, 'veyra')
  assert.ok(pluginContent.description, 'plugin has description')
  assert.strictEqual(pluginContent.mcpServers, './.mcp.json', 'manifest references root MCP config')
  assert.ok(fs.existsSync(path.resolve(path.dirname(pluginJsonPath), pluginContent.mcpServers)), 'manifest MCP config target exists')

  const mcpContent = JSON.parse(fs.readFileSync(mcpJsonPath, 'utf8'))
  assert.ok(mcpContent.mcpServers?.veyra, 'mcpServers.veyra is defined')
  assert.strictEqual(mcpContent.mcpServers.veyra.type, 'stdio')
  assert.strictEqual(mcpContent.mcpServers.veyra.command, 'node')
  assert.strictEqual(mcpContent.mcpServers.veyra.args[0], '${CLAUDE_PLUGIN_ROOT}/src/mcp-server.mjs')
  assert.strictEqual(mcpContent.mcpServers.veyra.env?.VEYRA_CLAUDE_PROJECT_DIR, '${CLAUDE_PROJECT_DIR}')

  const entrypoint = mcpContent.mcpServers.veyra.args[0].replace('${CLAUDE_PLUGIN_ROOT}', pluginRoot)
  const serverPath = path.resolve(entrypoint)
  assert.ok(serverPath.startsWith(`${pluginRoot}${path.sep}`), 'MCP entrypoint resolves under plugin root')
  assert.ok(fs.existsSync(serverPath), 'MCP server entry file exists')

  const packageContent = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'))
  assert.ok(packageContent.files.includes('.mcp.json'), 'npm package includes plugin-root .mcp.json')
  assert.ok(packageContent.files.includes('.claude-plugin/plugin.json'), 'npm package includes plugin manifest')
  assert.ok(packageContent.files.includes('.claude-plugin/marketplace.json'), 'npm package includes marketplace manifest')
  assert.ok(packageContent.files.includes('commands'), 'npm package includes plugin commands')
  assert.ok(!packageContent.files.includes('.claude-plugin'), 'npm package excludes the plugin directory glob')

  const marketplaceContent = JSON.parse(fs.readFileSync(marketplaceJsonPath, 'utf8'))
  assert.strictEqual(marketplaceContent.name, 'veyra')
  assert.ok(Array.isArray(marketplaceContent.plugins), 'marketplace plugins is array')
  assert.strictEqual(marketplaceContent.plugins[0].name, 'veyra')

  const hooksContent = JSON.parse(fs.readFileSync(hooksJsonPath, 'utf8'))
  assert.ok(hooksContent.hooks?.SessionStart, 'hooks.hooks.SessionStart is defined')
})

test('the graph plugin command targets the bundled helper and accepts a path', () => {
  const pluginRoot = path.resolve(import.meta.dirname, '..')
  const commandPath = path.join(pluginRoot, 'commands/graph.md')
  const raw = fs.readFileSync(commandPath, 'utf8')
  const match = raw.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/)
  assert.ok(match, 'command has YAML frontmatter')
  const [, frontmatter, body] = match
  assert.match(frontmatter, /^description: .+$/m)
  assert.match(frontmatter, /^argument-hint: /m)
  assert.ok(frontmatter.includes('allowed-tools:'))
  assert.ok(frontmatter.includes('Bash(node:*)'))
  // The command name is the plugin name plus the file stem; that pair is what
  // makes /veyra:graph exist.
  const pluginName = JSON.parse(fs.readFileSync(path.join(pluginRoot, '.claude-plugin/plugin.json'), 'utf8')).name
  assert.strictEqual(`/${pluginName}:${path.basename(commandPath, '.md')}`, '/veyra:graph')
  assert.ok(body.includes('${CLAUDE_PLUGIN_ROOT}/scripts/open-graph.mjs'))
  assert.ok(body.includes('$ARGUMENTS'))
})

test('importing the graph helper with a missing argv[1] stays silent', () => {
  // `veyra plugin install claude` imports this module under `node -e`, whose
  // argv[1] is arbitrary. A path that does not exist means "not the entry
  // script", not a failure worth a warning on every import.
  const helperUrl = pathToFileURL(path.resolve(import.meta.dirname, '..', 'scripts/open-graph.mjs')).href
  const result = spawnSync(process.execPath, ['-e', `import(${JSON.stringify(helperUrl)})`, path.resolve(import.meta.dirname, 'does-not-exist-argv1')], { encoding: 'utf8' })
  assert.strictEqual(result.status, 0, `import exited cleanly, stderr: ${result.stderr}`)
  assert.strictEqual(result.stderr.trim(), '', 'no entry-detection noise on import')
})
