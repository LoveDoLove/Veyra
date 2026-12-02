/**
 * Veyra — OpenCode native plugin adapter.
 *
 * This file is the only OpenCode-specific seam. It builds one host runtime
 * through `createHostRuntime`, registers the authoritative tool definitions,
 * and forwards each execution with OpenCode's `sessionID` as the opaque
 * conversation id. No workspace is inferred from cwd, paths, or prompt text.
 *
 * OpenCode is a peer runtime here. The adapter never imports an OpenCode SDK
 * so Veyra's own test suite and DSH plugin keep working without it.
 */

import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { createHostRuntime } from './plugin.mjs'
import { expandHome } from './ids.mjs'
import { toRawOutputSchema } from './tools.mjs'

/** Turn Veyra's author-facing parameter DSL into OpenCode's JSON Schema input. */
function toolInputSchema(parameters) {
  const schema = toRawOutputSchema({ type: 'object', properties: parameters })
  return schema && typeof schema === 'object' && schema.type === 'object' ? schema : { type: 'object', properties: {} }
}

function renderToolValue(def, input, value) {
  if (typeof def.output?.render === 'function') {
    const blocks = def.output.render(input, value)
    if (Array.isArray(blocks)) {
      return blocks.map((block) => (typeof block?.text === 'string' ? block.text : JSON.stringify(block))).join('\n')
    }
    if (typeof blocks === 'string') return blocks
  }
  if (value === undefined) return ''
  return JSON.stringify(value, null, 2)
}

/**
 * DSH owns workspace identity. When both hosts run on one machine, DSH's
 * persisted registry is the only shared source of WorkspaceIds, so the same
 * workspace maps to the same room in both hosts without duplicating ids in
 * OpenCode config. Read-only; an unreadable file fails closed (returns null).
 */
function dshWorkspaceRegistry(dshHome) {
  let doc
  try {
    // `~/.dsh` is what people write in config; expand it the way config.home is.
    doc = JSON.parse(readFileSync(join(expandHome(dshHome), 'storages', 'workspace.json'), 'utf8'))
  } catch {
    return null
  }
  const tables = doc?.tables?.workspaces
  if (!tables || typeof tables !== 'object') return null
  const records = Object.entries(tables).map(([id, workspace]) => ({
    id,
    path: workspace?.path,
    sessionIds: Array.isArray(workspace?.sessionIds) ? workspace.sessionIds : [],
    title: workspace?.title,
  }))
  return { list: () => records }
}

/**
 * OpenCode supplies workspace bindings explicitly. Either a ready registry
 * service, a plain list of workspace records, or a DSH home whose persisted
 * registry is read. All are used verbatim by the same resolver DSH uses.
 */
function workspaceRegistryFrom(options) {
  if (options.workspaceRegistry && typeof options.workspaceRegistry.list === 'function') {
    return options.workspaceRegistry
  }
  if (Array.isArray(options.workspaces)) {
    return { list: () => options.workspaces }
  }
  if (typeof options.dshHome === 'string' && options.dshHome.trim()) {
    return dshWorkspaceRegistry(options.dshHome.trim())
  }
  return null
}

/**
 * Workspace identity comes only from an explicit `options.sessionBindings`
 * entry (session id → workspace id). The record is looked up in the registry at
 * call time, so a binding whose workspace was deleted fails closed instead of
 * resolving somewhere else. cwd is never consulted for identity.
 */
async function boundWorkspace(registry, bindings, sessionID) {
  const workspaceId = bindings && typeof bindings === 'object' ? bindings[sessionID] : undefined
  if (typeof workspaceId !== 'string' || !workspaceId.trim()) {
    const err = new Error('Veyra OpenCode session is not bound to a workspace; set options.sessionBindings for this session')
    err.code = 'VEYRA_OPENCODE_CONTEXT_INVALID'
    throw err
  }
  const records = await registry.list?.()
  const record = Array.isArray(records) ? records.find((entry) => entry?.id === workspaceId.trim()) : null
  if (typeof record?.path !== 'string' || !record.path.trim()) {
    const err = new Error(`Veyra OpenCode session binding names an unknown workspace: ${workspaceId.trim()}`)
    err.code = 'VEYRA_OPENCODE_CONTEXT_INVALID'
    throw err
  }
  return record
}

/**
 * Register and execute Veyra tools inside an OpenCode server plugin.
 *
 * `home` selects the Veyra storage root. `workspaces`, `workspaceRegistry`, or
 * `dshHome` supplies the explicit registry records. `sessionBindings`
 * (session id → workspace id) is the only source of Workspace identity: an
 * unbound session fails closed, and nothing is inferred from cwd or paths.
 *
 * @param {object} ctx OpenCode plugin context
 * @returns {Promise<() => Promise<void>>} async cleanup
 */
export async function setupOpenCodePlugin(ctx) {
  const options = ctx?.options && typeof ctx.options === 'object' ? ctx.options : {}
  const workspaceRegistry = workspaceRegistryFrom(options)
  if (!workspaceRegistry) {
    throw new Error('Veyra OpenCode plugin requires explicit options.workspaces or options.workspaceRegistry')
  }

  const config = options.home ? { home: options.home } : {}
  const host = createHostRuntime({
    config,
    workspaceRegistry,
    logger: options.logger || ctx?.logger,
  })
  const defs = host.tools.definitions()

  const registration = await ctx.tool.transform((editor) => {
    for (const def of defs) {
      editor.add({
        name: def.name,
        description: def.description,
        input: toolInputSchema(def.parameters),
        options: { codemode: false },
        execute: async (input, context) => {
          const sessionID = context?.sessionID
          if (typeof sessionID !== 'string' || !sessionID.trim()) {
            const err = new Error('Veyra OpenCode tool requires context.sessionID')
            err.code = 'VEYRA_OPENCODE_CONTEXT_INVALID'
            throw err
          }
          const args = input && typeof input === 'object' ? input : {}
          const workspace = await boundWorkspace(workspaceRegistry, options.sessionBindings, sessionID)
          const value = await host.tools.execute(def.name, args, { conversationId: sessionID, workspace })
          return { content: renderToolValue(def, args, value) }
        },
      })
    }
  })

  return async () => {
    await registration.dispose()
    host.dispose()
  }
}

export const openCodePlugin = {
  id: 'veyra',
  setup: (ctx) => setupOpenCodePlugin(ctx),
}
