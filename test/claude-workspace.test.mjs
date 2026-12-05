import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { mkdtempSync, mkdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { claudeWorkspaceId, createClaudeHost } from '../src/claude-workspace.mjs'
import { closeAllStores } from '../src/store.mjs'
import { roomIdForWorkspaceId } from '../src/rooms.mjs'

const roots = []
const hosts = []

function tempDir(prefix) {
  const path = mkdtempSync(join(tmpdir(), prefix))
  roots.push(path)
  return path
}

afterEach(() => {
  for (const host of hosts.splice(0)) host.dispose()
  closeAllStores()
  for (const path of roots.splice(0)) rmSync(path, { recursive: true, force: true })
})

test('Claude workspace IDs are stable, canonical, namespaced, and independent of process cwd', () => {
  const parent = tempDir('veyra-claude-id-')
  const root = join(parent, 'project')
  mkdirSync(root)
  const canonical = realpathSync.native(root)
  const alias = join(parent, 'project-alias')
  symlinkSync(root, alias)
  const expected = `claude_${createHash('sha256').update(canonical).digest('hex')}`
  const originalCwd = process.cwd()
  try {
    assert.equal(claudeWorkspaceId(root), expected)
    assert.equal(claudeWorkspaceId(alias), expected)
    process.chdir(parent)
    assert.equal(claudeWorkspaceId(root), expected)
  } finally {
    process.chdir(originalCwd)
  }
})

test('relative project roots are rejected before resolution', () => {
  const originalCwd = process.cwd()
  try {
    process.chdir(tmpdir())
    assert.throws(() => claudeWorkspaceId('project'), /absolute path/i)
    assert.throws(() => claudeWorkspaceId('relative/project'), /absolute path/i)
  } finally {
    process.chdir(originalCwd)
  }
})

test('relative project root fails even when cwd makes it resolve', () => {
  const existing = tempDir('veyra-claude-existing-')
  const originalCwd = process.cwd()
  try {
    process.chdir(existing)
    // With cwd set to an existing directory, resolve('project') would land inside it.
    assert.throws(() => claudeWorkspaceId('project'), /absolute path/i)
    assert.throws(() => createClaudeHost({
      projectRoot: 'project',
      sessionId: 'opaque-session',
      config: { home: tempDir('veyra-claude-home-') },
    }), /absolute path/i)
  } finally {
    process.chdir(originalCwd)
  }
})

test('opaque session ID is passed through unchanged', () => {
  const home = tempDir('veyra-claude-home-')
  const root = join(tempDir('veyra-claude-project-'), 'project')
  mkdirSync(root)
  const host = createClaudeHost({
    projectRoot: root,
    sessionId: '  opaque-session-with-spaces  ',
    config: { home },
  })
  hosts.push(host)

  assert.equal(host.conversationId, '  opaque-session-with-spaces  ')
  assert.deepEqual(host.workspace.sessionIds, ['  opaque-session-with-spaces  '])
})

test('different canonical project roots receive different Claude workspace IDs', () => {
  const first = join(tempDir('veyra-claude-root-a-'), 'project')
  const second = join(tempDir('veyra-claude-root-b-'), 'project')
  mkdirSync(first)
  mkdirSync(second)
  assert.notEqual(claudeWorkspaceId(first), claudeWorkspaceId(second))
  assert.match(claudeWorkspaceId(first), /^claude_[a-f0-9]{64}$/)
})

test('identity and host construction reject missing, blank, and non-directory roots', () => {
  const file = join(tempDir('veyra-claude-file-'), 'not-a-directory')
  writeFileSync(file, 'file')

  for (const projectRoot of [undefined, '', '   ', join(file, 'missing'), file]) {
    assert.throws(() => claudeWorkspaceId(projectRoot), /project root/i)
    assert.throws(() => createClaudeHost({ projectRoot, sessionId: 'opaque-session', config: { home: tempDir('veyra-claude-home-') } }), /project root/i)
  }
})

test('Claude host executes tools through its explicit workspace room and isolates roots', async () => {
  const home = tempDir('veyra-claude-home-')
  const rootA = join(tempDir('veyra-claude-project-a-'), 'project')
  const rootB = join(tempDir('veyra-claude-project-b-'), 'project')
  mkdirSync(rootA)
  mkdirSync(rootB)
  const hostA = createClaudeHost({ projectRoot: rootA, sessionId: 'opaque-session-a', config: { home } })
  const hostB = createClaudeHost({ projectRoot: rootB, sessionId: 'opaque-session-b', config: { home } })
  hosts.push(hostA, hostB)

  assert.equal(hostA.workspace.id, claudeWorkspaceId(rootA))
  assert.equal(hostA.workspace.path, realpathSync.native(rootA))
  assert.deepEqual(hostA.workspace.sessionIds, ['opaque-session-a'])
  assert.equal(hostA.conversationId, 'opaque-session-a')
  assert.equal(hostA.cwd, realpathSync.native(rootA))
  assert.equal(hostA.host.health().registryState, 'available')

  const writtenA = await hostA.host.tools.execute('veyra_remember', {
    title: 'Claude project A',
    body: 'CLAUDE_PROJECT_A_MARKER only visible in project A',
    kind: 'memory',
  }, { conversationId: hostA.conversationId, workspace: hostA.workspace, cwd: hostA.cwd })
  assert.equal(writtenA.ok, true)

  const resolved = hostA.host.runtime.memoryServer.storesFor({
    session: { id: hostA.conversationId },
    workspace: hostA.workspace,
    cwd: hostA.cwd,
  })
  assert.equal(resolved.ok, true)
  assert.equal(resolved.binding.workspaceId, hostA.workspace.id)
  assert.equal(resolved.roomId, roomIdForWorkspaceId(hostA.workspace.id))

  const visibleA = await hostA.host.tools.execute('veyra_recall', {
    query: 'CLAUDE_PROJECT_A_MARKER',
  }, { conversationId: hostA.conversationId, workspace: hostA.workspace, cwd: hostA.cwd })
  assert.equal(visibleA.ok, true)
  assert.equal(visibleA.items.some((item) => item.id === writtenA.record.id), true)

  const hiddenFromB = await hostB.host.tools.execute('veyra_recall', {
    query: 'CLAUDE_PROJECT_A_MARKER',
  }, { conversationId: hostB.conversationId, workspace: hostB.workspace, cwd: hostB.cwd })
  assert.equal(hiddenFromB.ok, true)
  assert.equal(hiddenFromB.items.some((item) => item.id === writtenA.record.id), false)
})
