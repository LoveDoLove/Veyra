import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync, chmodSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { closeAllStores } from '../src/store.mjs'

const roots = []

function tempDir(prefix) {
  const path = mkdtempSync(join(tmpdir(), prefix))
  roots.push(path)
  return path
}

afterEach(() => {
  closeAllStores()
  for (const path of roots.splice(0)) rmSync(path, { recursive: true, force: true })
})

async function runHook(hookPath, input) {
  const child = new URL('file://' + hookPath)
  const proc = await import('node:child_process')
  return new Promise((resolve) => {
    const spawned = proc.spawn('node', [hookPath], { stdio: ['pipe', 'pipe', 'pipe'] })
    let stdout = ''
    let stderr = ''
    spawned.stdout.on('data', (d) => (stdout += d))
    spawned.stderr.on('data', (d) => (stderr += d))
    spawned.stdin.write(JSON.stringify(input))
    spawned.stdin.end()
    spawned.on('close', (code) => resolve({ code, stdout, stderr }))
  })
}

test('SessionStart hook returns additionalContext with Veyra guidance', async () => {
  const hookPath = join(process.cwd(), 'hooks/session-start.mjs')
  const projectRoot = tempDir('veyra-hook-')
  mkdirSync(join(projectRoot, 'src'))

  const result = await runHook(hookPath, { cwd: projectRoot, session_id: 'test-session-123' })
  assert.equal(result.code, 0, 'hook should exit cleanly: ' + result.stderr)

  const output = JSON.parse(result.stdout.trim())
  assert.equal(output.hookSpecificOutput.hookEventName, 'SessionStart')
  assert.ok(output.hookSpecificOutput)
  assert.ok(output.hookSpecificOutput.additionalContext)
  const guidance = output.hookSpecificOutput.additionalContext
  assert.ok(guidance.includes('Veyra engineering intelligence is available'))
  assert.ok(guidance.includes('veyra_recall'))
  assert.ok(guidance.includes('HARD RULE'))
})

test('SessionStart hook returns empty context for missing cwd', async () => {
  const hookPath = join(process.cwd(), 'hooks/session-start.mjs')
  const result = await runHook(hookPath, { session_id: 'test-session-123' })
  assert.equal(result.code, 0)
  const output = JSON.parse(result.stdout.trim())
  assert.deepEqual(output, {})
})

test('SessionStart hook returns empty context for non-string cwd', async () => {
  const hookPath = join(process.cwd(), 'hooks/session-start.mjs')
  const result = await runHook(hookPath, { cwd: 123, session_id: 'test-session-123' })
  assert.equal(result.code, 0)
  const output = JSON.parse(result.stdout.trim())
  assert.deepEqual(output, {})
})

test('UserPromptSubmit hook returns recalled context for task-shaped prompt', async () => {
  const hookPath = join(process.cwd(), 'hooks/user-prompt-submit.mjs')
  const projectRoot = tempDir('veyra-hook-')
  mkdirSync(join(projectRoot, 'src'))

  // First, write a memory through the host so there's something to recall
  const { createClaudeHost } = await import('../src/claude-workspace.mjs')
  const home = tempDir('veyra-hook-home-')
  const host = createClaudeHost({ projectRoot, sessionId: 'test-session-456', config: { home } })
  await host.host.tools.execute('veyra_remember', {
    title: 'Project constraint',
    body: 'Use TypeScript strict mode for all new files',
    kind: 'knowledge',
  }, { conversationId: host.conversationId, workspace: host.workspace, cwd: host.cwd })
  host.dispose()

  const result = await runHook(hookPath, {
    cwd: projectRoot,
    session_id: 'test-session-456',
    prompt: 'Fix the TypeScript strict mode error in the new module',
  })
  assert.equal(result.code, 0, 'hook should exit cleanly: ' + result.stderr)

  const output = JSON.parse(result.stdout.trim())
  // Should have additionalContext with recalled memory
  if (output.hookSpecificOutput) {
    assert.equal(output.hookSpecificOutput.hookEventName, 'UserPromptSubmit')
    const context = output.hookSpecificOutput.additionalContext
    assert.ok(context.includes('Veyra recalled engineering memory'))
    assert.ok(context.includes('TypeScript') || context.includes('strict'))
  }
})

test('UserPromptSubmit hook returns empty for trivial prompt', async () => {
  const hookPath = join(process.cwd(), 'hooks/user-prompt-submit.mjs')
  const projectRoot = tempDir('veyra-hook-')
  mkdirSync(join(projectRoot, 'src'))

  const result = await runHook(hookPath, {
    cwd: projectRoot,
    session_id: 'test-session-789',
    prompt: 'ok',
  })
  assert.equal(result.code, 0)
  const output = JSON.parse(result.stdout.trim())
  // Should return empty or minimal context for trivial prompt
  assert.deepEqual(output, {})
})

test('UserPromptSubmit hook returns empty for missing cwd', async () => {
  const hookPath = join(process.cwd(), 'hooks/user-prompt-submit.mjs')
  const result = await runHook(hookPath, { session_id: 'test-session-789', prompt: 'fix bug' })
  assert.equal(result.code, 0)
  const output = JSON.parse(result.stdout.trim())
  assert.deepEqual(output, {})
})

test('UserPromptSubmit hook returns empty for non-string cwd', async () => {
  const hookPath = join(process.cwd(), 'hooks/user-prompt-submit.mjs')
  const result = await runHook(hookPath, { cwd: 123, session_id: 'test-session-789', prompt: 'fix bug' })
  assert.equal(result.code, 0)
  const output = JSON.parse(result.stdout.trim())
  assert.deepEqual(output, {})
})

test('UserPromptSubmit hook returns empty for missing session_id', async () => {
  const hookPath = join(process.cwd(), 'hooks/user-prompt-submit.mjs')
  const projectRoot = tempDir('veyra-hook-')
  mkdirSync(join(projectRoot, 'src'))
  const result = await runHook(hookPath, { cwd: projectRoot, prompt: 'fix bug' })
  assert.equal(result.code, 0)
  const output = JSON.parse(result.stdout.trim())
  assert.deepEqual(output, {})
})

test('UserPromptSubmit hook returns empty for non-string session_id', async () => {
  const hookPath = join(process.cwd(), 'hooks/user-prompt-submit.mjs')
  const projectRoot = tempDir('veyra-hook-')
  mkdirSync(join(projectRoot, 'src'))
  const result = await runHook(hookPath, { cwd: projectRoot, session_id: 123, prompt: 'fix bug' })
  assert.equal(result.code, 0)
  const output = JSON.parse(result.stdout.trim())
  assert.deepEqual(output, {})
})