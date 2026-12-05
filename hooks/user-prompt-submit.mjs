#!/usr/bin/env node
import { createClaudeHost } from '../src/claude-workspace.mjs'
import { createContextProvider } from '../src/context.mjs'

function readStdin() {
  return new Promise((resolve) => {
    const chunks = []
    process.stdin.on('data', (chunk) => chunks.push(chunk))
    process.stdin.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    process.stdin.resume()
  })
}

async function main() {
  const raw = await readStdin()
  if (!raw.trim()) {
    console.error('[veyra-user-prompt-submit] empty stdin')
    console.log(JSON.stringify({}))
    process.exit(0)
  }
  let event
  try {
    event = JSON.parse(raw)
  } catch (err) {
    console.error('[veyra-user-prompt-submit] invalid JSON:', err.message)
    console.log(JSON.stringify({}))
    process.exit(1)
  }

  const cwd = event?.cwd
  const sessionId = event?.session_id
  const prompt = event?.prompt

  if (!cwd || typeof cwd !== 'string') {
    console.error('[veyra-user-prompt-submit] missing or invalid cwd')
    console.log(JSON.stringify({}))
    process.exit(0)
  }

  if (!sessionId || typeof sessionId !== 'string') {
    console.error('[veyra-user-prompt-submit] missing or invalid session_id')
    console.log(JSON.stringify({}))
    process.exit(0)
  }

  try {
    const host = createClaudeHost({
      projectRoot: cwd,
      sessionId,
      config: {},
      logger: {
        info: (msg) => process.stderr.write(`[veyra-user-prompt-submit] ${msg}\n`),
        warn: (msg) => process.stderr.write(`[veyra-user-prompt-submit] WARN: ${msg}\n`),
        error: (msg) => process.stderr.write(`[veyra-user-prompt-submit] ERROR: ${msg}\n`),
      },
    })

    const contextProvider = createContextProvider(host.runtime)

    const assembleContext = {
      agent: {
        session: {
          id: sessionId,
          workspace: cwd,
          deriveMessages: () => prompt ? [{ role: 'user', content: prompt }] : [],
        },
      },
    }

    const recalledContext = contextProvider(assembleContext)

    host.dispose()

    if (!recalledContext || !recalledContext.trim()) {
      console.log(JSON.stringify({}))
      return
    }

    console.log(JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'UserPromptSubmit',
        additionalContext: recalledContext,
      },
    }))
  } catch (err) {
    console.error('[veyra-user-prompt-submit] error:', err.message)
    console.log(JSON.stringify({}))
  }
}

main()