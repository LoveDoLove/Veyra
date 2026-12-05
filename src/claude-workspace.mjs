import { createHash } from 'node:crypto'
import { realpathSync, statSync } from 'node:fs'
import { basename, isAbsolute, resolve } from 'node:path'

import { createHostRuntime } from './plugin.mjs'

function canonicalProjectRoot(projectRoot) {
  if (typeof projectRoot !== 'string' || !projectRoot.trim()) {
    throw new Error('Claude project root is required')
  }

  const trimmed = projectRoot.trim()
  if (!isAbsolute(trimmed)) {
    throw new Error('Claude project root must be an absolute path')
  }

  try {
    const canonical = realpathSync.native(resolve(trimmed))
    if (!statSync(canonical).isDirectory()) throw new Error('not a directory')
    return canonical
  } catch {
    throw new Error('Claude project root must be an existing directory')
  }
}

export function claudeWorkspaceId(projectRoot) {
  const canonical = canonicalProjectRoot(projectRoot)
  return `claude_${createHash('sha256').update(canonical).digest('hex')}`
}

export function createClaudeHost({ projectRoot, sessionId, config, logger } = {}) {
  const cwd = canonicalProjectRoot(projectRoot)
  if (typeof sessionId !== 'string' || !sessionId.trim()) {
    throw new Error('Claude session id is required')
  }
  const conversationId = sessionId
  const workspace = {
    id: claudeWorkspaceId(cwd),
    path: cwd,
    sessionIds: [conversationId],
    title: basename(cwd) || cwd,
  }
  const workspaceRegistry = { list: () => [workspace] }
  const host = createHostRuntime({ config, workspaceRegistry, logger })

  return {
    host,
    workspace,
    conversationId,
    cwd,
    dispose: () => host.dispose(),
  }
}
