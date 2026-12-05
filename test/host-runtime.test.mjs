/**
 * Public host-neutral runtime API.
 *
 * These tests drive Veyra without Cordis. They prove that a second agent host
 * can create the same runtime, read the same authoritative tool definitions,
 * and execute tools against an explicit workspace registry while isolation and
 * fail-closed resolution stay intact.
 */

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

import { apply, createHostRuntime, createRuntime, DEFAULT_CONFIG } from '../src/plugin.mjs'
import { buildToolDefinitions } from '../src/tools.mjs'
import { fakeRegistry } from './helpers/room.mjs'
import { closeAllStores } from '../src/store.mjs'

const silentLogger = { info: () => {}, warn: () => {}, debug: () => {} }

function tempHome() {
  return mkdtempSync(join(tmpdir(), 'veyra-host-runtime-'))
}

test('createHostRuntime builds a real runtime without Cordis', () => {
  const home = tempHome()
  const registry = fakeRegistry([
    { id: 'ws-alpha', path: '/workspace/alpha', sessionIds: ['conv-alpha'] },
  ])
  try {
    const host = createHostRuntime({ config: { home }, workspaceRegistry: registry, logger: silentLogger })
    assert.equal(host.runtime.veyraHome, resolve(home))
    assert.equal(host.runtime.recallLimit, DEFAULT_CONFIG.recallLimit)
    assert.equal(host.runtime.observe, true)
    assert.equal(host.runtime.learn, true)
    assert.equal(host.health().mode, 'registry')
    assert.equal(host.health().registryState, 'available')
    assert.equal(typeof createRuntime, 'function', 'the DSH factory is public and shared')
  } finally {
    closeAllStores()
    rmSync(home, { recursive: true, force: true })
  }
})

test('host API exposes the authoritative tool definitions and schemas', () => {
  const home = tempHome()
  const registry = fakeRegistry([
    { id: 'ws-alpha', path: '/workspace/alpha', sessionIds: ['conv-alpha'] },
  ])
  try {
    const host = createHostRuntime({ config: { home }, workspaceRegistry: registry, logger: silentLogger })
    const defs = host.tools.definitions()
    assert.deepEqual(
      defs.map((def) => def.name),
      buildToolDefinitions(host.runtime).map((def) => def.name),
    )
    assert.equal(defs.length, 12)
    const remember = defs.find((def) => def.name === 'veyra_remember')
    assert.equal(remember.parameters.title.type, 'string')
    assert.equal(remember.parameters.title.required, true)
    assert.equal(remember.output.schema.type, 'object')
    assert.ok(remember.output.schema.properties.record)
  } finally {
    closeAllStores()
    rmSync(home, { recursive: true, force: true })
  }
})

test('host API executes tools and keeps workspaces isolated by conversation binding', async () => {
  const home = tempHome()
  const registry = fakeRegistry([
    { id: 'ws-alpha', path: '/workspace/alpha', sessionIds: ['conv-alpha'] },
    { id: 'ws-beta', path: '/workspace/beta', sessionIds: ['conv-beta'] },
  ])
  try {
    const host = createHostRuntime({ config: { home }, workspaceRegistry: registry, logger: silentLogger })
    const written = await host.tools.execute('veyra_remember', {
      title: 'host alpha memory',
      body: 'HOST_ALPHA_MARKER durable note',
      kind: 'memory',
    }, { conversationId: 'conv-alpha' })
    assert.equal(written.ok, true)
    const id = written.record.id

    const byAlpha = await host.tools.execute('veyra_inspect', { id }, { conversationId: 'conv-alpha' })
    assert.equal(byAlpha.ok, true)
    assert.equal(byAlpha.record.id, id)

    const byBeta = await host.tools.execute('veyra_inspect', { id }, { conversationId: 'conv-beta' })
    assert.equal(byBeta.ok, false, 'the other workspace must not see the record')
    assert.equal(byBeta.record, undefined)
  } finally {
    closeAllStores()
    rmSync(home, { recursive: true, force: true })
  }
})

test('host API fails closed for unbound conversations and missing registries', async () => {
  const home = tempHome()
  const registry = fakeRegistry([
    { id: 'ws-alpha', path: '/workspace/alpha', sessionIds: ['conv-alpha'] },
  ])
  try {
    const host = createHostRuntime({ config: { home }, workspaceRegistry: registry, logger: silentLogger })
    await assert.rejects(
      () => host.tools.execute('veyra_recall', { query: 'anything' }, { conversationId: 'unbound' }),
      (err) => {
        assert.equal(err.code, 'VEYRA_MEMORY_UNAVAILABLE')
        assert.match(err.message, /workspace-context-missing/)
        return true
      },
    )

    const noRegistry = createHostRuntime({ config: { home }, logger: silentLogger })
    await assert.rejects(
      () => noRegistry.tools.execute('veyra_remember', { title: 'x', body: 'y' }, { conversationId: 'conv-alpha' }),
      (err) => {
        assert.equal(err.code, 'VEYRA_MEMORY_UNAVAILABLE')
        assert.match(err.message, /workspace-registry-unavailable/)
        return true
      },
    )
  } finally {
    closeAllStores()
    rmSync(home, { recursive: true, force: true })
  }
})

test('DSH plugin registers the same tool definitions as the host-neutral API', async () => {
  const home = tempHome()
  const registry = fakeRegistry([
    { id: 'ws-alpha', path: '/workspace/alpha', sessionIds: ['conv-alpha'] },
  ])
  const registered = []
  const ctx = {
    tools: { register: (def) => registered.push(def) },
    logger: silentLogger,
    workspaceRegistry: registry,
  }
  try {
    apply(ctx, { home })
    // DSH tool registration is async (`void registerTools(...).then(...)`).
    await new Promise((resolve) => setTimeout(resolve, 10))
    const host = createHostRuntime({ config: { home }, workspaceRegistry: registry, logger: silentLogger })
    assert.deepEqual(
      registered.map((def) => def.name).sort(),
      host.tools.definitions().map((def) => def.name).sort(),
    )
  } finally {
    closeAllStores()
    rmSync(home, { recursive: true, force: true })
  }
})
