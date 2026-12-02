import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { setupOpenCodePlugin } from '../src/opencode-adapter.mjs'
import { createHostRuntime } from '../src/plugin.mjs'
import { buildToolDefinitions, toRawOutputSchema } from '../src/tools.mjs'
import { fakeRegistry, testHome } from './helpers/room.mjs'

const silentLogger = { debug() {}, info() {}, warn() {}, error() {} }

function fakeOpenCodeCtx(options, state) {
  const registration = {
    disposed: false,
    async dispose() {
      this.disposed = true
    },
  }
  return {
    options,
    logger: silentLogger,
    tool: {
      async transform(fn) {
        const editor = {
          added: [],
          add(tool) {
            this.added.push(tool)
          },
          get(name) {
            return this.added.find((tool) => tool.name === name)
          },
          list() {
            return this.added.slice()
          },
        }
        state.editor = editor
        state.registration = registration
        fn(editor)
        return registration
      },
    },
  }
}

const minimalArgs = {
  veyra_remember: { title: 'OpenCode adapter', body: 'Shared through one Veyra Core.' },
  veyra_recall: { query: 'OpenCode adapter' },
  veyra_inspect: { id: 'vey_missing' },
  veyra_forget: { id: 'vey_missing' },
  veyra_promote: { id: 'vey_missing' },
  veyra_feedback: { id: 'vey_missing', outcome: 'success' },
  veyra_code_status: { repo: '/workspace/veyra' },
  veyra_change_impact: { repo: '/workspace/veyra' },
}

test('OpenCode plugin registers the authoritative tool set without an OpenCode SDK', async (t) => {
  const home = testHome(t)
  const registry = fakeRegistry([{ id: 'w_shared', path: '/workspace/veyra', sessionIds: ['ses-alpha'], title: 'shared' }])
  const state = {}
  await setupOpenCodePlugin(fakeOpenCodeCtx({ home, workspaceRegistry: registry }, state))

  const authoritative = buildToolDefinitions({})
  const registered = state.editor.list()
  assert.deepEqual(registered.map((tool) => tool.name).sort(), authoritative.map((tool) => tool.name).sort())
  for (const def of authoritative) {
    const tool = state.editor.get(def.name)
    assert.equal(typeof tool.execute, 'function', `${def.name} has an executor`)
    assert.deepEqual(tool.input, toRawOutputSchema({ type: 'object', properties: def.parameters }), `${def.name} keeps the authoritative input schema`)
    assert.equal(tool.options?.codemode, false, `${def.name} stays out of codemode`)
  }
})

test('every registered OpenCode tool executes and returns content', async (t) => {
  const home = testHome(t)
  const registry = fakeRegistry([{ id: 'w_shared', path: '/workspace/veyra', sessionIds: ['ses-alpha'], title: 'shared' }])
  const state = {}
  await setupOpenCodePlugin(fakeOpenCodeCtx({
    home,
    workspaceRegistry: registry,
    sessionBindings: { 'ses-alpha': 'w_shared' },
  }, state))

  for (const tool of state.editor.list()) {
    const args = minimalArgs[tool.name] || {}
    const result = await tool.execute(args, { sessionID: 'ses-alpha' })
    assert.equal(typeof result, 'object', `${tool.name} returns an object`)
    assert.equal(typeof result.content, 'string', `${tool.name} returns text content`)
    assert.ok(result.content.length > 0, `${tool.name} returns non-empty content`)
  }
})

test('OpenCode and a second host runtime share one Workspace room', async (t) => {
  const home = testHome(t)
  const registry = fakeRegistry([{
    id: 'w_shared',
    path: '/workspace/veyra',
    sessionIds: ['ses-alpha', 'ses-beta'],
    title: 'shared',
  }])
  const state = {}
  await setupOpenCodePlugin(fakeOpenCodeCtx({
    home,
    workspaceRegistry: registry,
    sessionBindings: { 'ses-alpha': 'w_shared' },
  }, state))

  const remembered = await state.editor.get('veyra_remember').execute(
    { title: 'Shared OpenCode memory', body: 'Written by the OpenCode adapter.' },
    { sessionID: 'ses-alpha' },
  )
  assert.match(remembered.content, /Remembered vey_/)

  const otherHost = createHostRuntime({ config: { home }, workspaceRegistry: registry, logger: silentLogger })
  try {
    const recalled = await otherHost.tools.execute('veyra_recall', { query: 'Shared OpenCode memory' }, { conversationId: 'ses-beta' })
    assert.equal(recalled.ok, true)
    assert.match(JSON.stringify(recalled), /Shared OpenCode memory/)
  } finally {
    otherHost.dispose()
  }
})

test('an unbound session fails closed even inside a registered workspace directory', async (t) => {
  const home = testHome(t)
  const registry = fakeRegistry([{ id: 'w_shared', path: '/workspace/veyra', sessionIds: ['ses-alpha'], title: 'shared' }])
  const state = {}
  const ctx = fakeOpenCodeCtx({ home, workspaceRegistry: registry }, state)
  // A cwd inside the registered tree is not identity: it must not pick the room.
  ctx.session = { async get() { return { location: { directory: '/workspace/veyra/src' } } } }
  await setupOpenCodePlugin(ctx)
  const remember = state.editor.get('veyra_remember')

  await assert.rejects(
    () => remember.execute({ title: 'x', body: 'y' }, { sessionID: 'ses-unbound' }),
    (err) => err.code === 'VEYRA_OPENCODE_CONTEXT_INVALID' && /not bound/.test(err.message),
  )
  await assert.rejects(
    () => remember.execute({ title: 'x', body: 'y' }, {}),
    (err) => err.code === 'VEYRA_OPENCODE_CONTEXT_INVALID',
  )
})

test('setup requires an explicit workspace registry', async () => {
  const state = {}
  await assert.rejects(
    () => setupOpenCodePlugin(fakeOpenCodeCtx({}, state)),
    /requires explicit options\.workspaces or options\.workspaceRegistry/,
  )
})

test('options.workspaces is accepted as an explicit registry list', async (t) => {
  const home = testHome(t)
  const workspaces = [{ id: 'w_shared', path: '/workspace/veyra', sessionIds: ['ses-alpha'], title: 'shared' }]
  const state = {}
  await setupOpenCodePlugin(fakeOpenCodeCtx({
    home,
    workspaces,
    sessionBindings: { 'ses-alpha': 'w_shared' },
  }, state))

  const remembered = await state.editor.get('veyra_remember').execute(
    { title: 'Array registry', body: 'Workspaces list is an explicit binding source.' },
    { sessionID: 'ses-alpha' },
  )
  assert.match(remembered.content, /Remembered vey_/)
})

test('cleanup disposes the registration without disturbing another runtime', async (t) => {
  const home = testHome(t)
  const registry = fakeRegistry([{ id: 'w_shared', path: '/workspace/veyra', sessionIds: ['ses-alpha'], title: 'shared' }])
  const otherHost = createHostRuntime({ config: { home }, workspaceRegistry: registry, logger: silentLogger })
  const state = {}
  const cleanup = await setupOpenCodePlugin(fakeOpenCodeCtx({ home, workspaceRegistry: registry }, state))

  await cleanup()
  assert.equal(state.registration.disposed, true, 'tool registration is disposed')

  const health = await otherHost.tools.execute('veyra_health', {}, { conversationId: 'ses-alpha' })
  assert.equal(health.ok, true)
  otherHost.dispose()
})

test('options.dshHome reads the persisted DSH registry and a binding outranks the session cwd', async (t) => {
  const home = testHome(t)
  const dshHome = join(home, 'dsh')
  mkdirSync(join(dshHome, 'storages'), { recursive: true })
  writeFileSync(join(dshHome, 'storages', 'workspace.json'), JSON.stringify({
    tables: { workspaces: {
      w_shared: { path: '/workspace/veyra', title: 'shared', sessionIds: ['ses-alpha'] },
      w_other: { path: '/workspace/other', title: 'other', sessionIds: [] },
    } },
  }))
  const state = {}
  const ctx = fakeOpenCodeCtx({ home, dshHome, sessionBindings: { 'ses-runtime': 'w_shared' } }, state)
  // Bound to w_shared while running inside w_other's directory: w_shared wins.
  ctx.session = { async get() { return { location: { directory: '/workspace/other/src' } } } }
  await setupOpenCodePlugin(ctx)

  const remembered = await state.editor.get('veyra_remember').execute(
    { title: 'DSH registry', body: 'OpenCode reads the persisted DSH workspace ids.' },
    { sessionID: 'ses-runtime' },
  )
  assert.match(remembered.content, /Remembered vey_/)

  const recalled = await state.editor.get('veyra_recall').execute({ query: 'DSH registry' }, { sessionID: 'ses-runtime' })
  assert.match(recalled.content, /DSH registry/)

  // The record lives in w_shared, not in the workspace that contains the cwd.
  const other = createHostRuntime({
    config: { home },
    workspaceRegistry: { list: () => [{ id: 'w_other', path: '/workspace/other', sessionIds: [], title: 'other' }] },
    logger: silentLogger,
  })
  try {
    const elsewhere = await other.tools.execute('veyra_recall', { query: 'DSH registry' }, {
      conversationId: 'ses-check',
      workspace: { id: 'w_other', path: '/workspace/other' },
    })
    assert.doesNotMatch(JSON.stringify(elsewhere), /DSH registry/)
  } finally {
    other.dispose()
  }
})

test('unknown, stale, and forked session ids fail closed instead of resolving elsewhere', async (t) => {
  const home = testHome(t)
  const records = [{ id: 'w_shared', path: '/workspace/veyra', sessionIds: ['ses-forked'], title: 'shared' }]
  const registry = { list: () => records.map((record) => ({ ...record })) }
  const state = {}
  const ctx = fakeOpenCodeCtx({
    home,
    workspaceRegistry: registry,
    sessionBindings: { 'ses-pinned': 'w_shared', 'ses-unknown': 'w_missing', 'ses-stale': 'w_deleted' },
  }, state)
  ctx.session = { async get() { return { location: { directory: '/workspace/veyra' } } } }
  await setupOpenCodePlugin(ctx)
  const remember = state.editor.get('veyra_remember')
  const unbound = (err) => err.code === 'VEYRA_OPENCODE_CONTEXT_INVALID' && /not bound/.test(err.message)
  const unknown = (id) => (err) => err.code === 'VEYRA_OPENCODE_CONTEXT_INVALID'
    && err.message.includes(`unknown workspace: ${id}`)

  const pinned = await remember.execute({ title: 'Pinned', body: 'Bound by id, not by path.' }, { sessionID: 'ses-pinned' })
  assert.match(pinned.content, /Remembered vey_/)
  const recalled = await state.editor.get('veyra_recall').execute({ query: 'Pinned' }, { sessionID: 'ses-pinned' })
  assert.match(recalled.content, /Pinned/)

  // An unknown workspace id fails closed.
  await assert.rejects(
    () => remember.execute({ title: 'x', body: 'y' }, { sessionID: 'ses-unknown' }),
    unknown('w_missing'),
  )

  // A forked session that the registry still lists does not inherit the binding.
  await assert.rejects(
    () => remember.execute({ title: 'x', body: 'y' }, { sessionID: 'ses-forked' }),
    unbound,
  )

  // A workspace deleted after it was bound fails closed instead of falling back.
  records.push({ id: 'w_deleted', path: '/workspace/other', sessionIds: [], title: 'other' })
  const otherRoom = await remember.execute({ title: 'Other room', body: 'x' }, { sessionID: 'ses-stale' })
  assert.match(otherRoom.content, /Remembered vey_/)
  records.splice(records.findIndex((record) => record.id === 'w_deleted'), 1)
  await assert.rejects(
    () => remember.execute({ title: 'x', body: 'y' }, { sessionID: 'ses-stale' }),
    unknown('w_deleted'),
  )
  const pinnedRecall = await state.editor.get('veyra_recall').execute({ query: 'Other room' }, { sessionID: 'ses-pinned' })
  assert.doesNotMatch(pinnedRecall.content, /Other room/)
})

test('options.dshHome expands ~ the way config.home does', async (t) => {
  const home = testHome(t)
  const fakeUserHome = join(home, 'user')
  mkdirSync(join(fakeUserHome, 'dsh', 'storages'), { recursive: true })
  writeFileSync(join(fakeUserHome, 'dsh', 'storages', 'workspace.json'), JSON.stringify({
    tables: { workspaces: { w_tilde: { path: '/workspace/tilde', title: 'tilde', sessionIds: [] } } },
  }))

  const previous = process.env.HOME
  process.env.HOME = fakeUserHome
  t.after(() => {
    if (previous === undefined) delete process.env.HOME
    else process.env.HOME = previous
  })

  const state = {}
  const ctx = fakeOpenCodeCtx({ home, dshHome: '~/dsh', sessionBindings: { 'ses-tilde': 'w_tilde' } }, state)
  await setupOpenCodePlugin(ctx)

  const remembered = await state.editor.get('veyra_remember').execute(
    { title: 'Tilde registry', body: 'A literal ~ in dshHome still finds the registry.' },
    { sessionID: 'ses-tilde' },
  )
  assert.match(remembered.content, /Remembered vey_/)
})
