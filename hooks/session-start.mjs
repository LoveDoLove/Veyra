#!/usr/bin/env node
import { createClaudeHost } from '../src/claude-workspace.mjs'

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
    console.error('[veyra-session-start] empty stdin')
    process.exit(0)
  }
  let event
  try {
    event = JSON.parse(raw)
  } catch (err) {
    console.error('[veyra-session-start] invalid JSON:', err.message)
    process.exit(1)
  }

  const cwd = event?.cwd
  if (!cwd || typeof cwd !== 'string') {
    console.error('[veyra-session-start] missing or invalid cwd')
    console.log(JSON.stringify({}))
    process.exit(0)
  }

  try {
    const sessionId = event?.session_id || 'session-start-' + Date.now()
    const host = createClaudeHost({
      projectRoot: cwd,
      sessionId,
      config: {},
      logger: {
        info: (msg) => process.stderr.write(`[veyra-session-start] ${msg}\n`),
        warn: (msg) => process.stderr.write(`[veyra-session-start] WARN: ${msg}\n`),
        error: (msg) => process.stderr.write(`[veyra-session-start] ERROR: ${msg}\n`),
      },
    })

    // Build the guidance payload
    const guidance = [
      'Veyra engineering intelligence is available in this session.',
      'Tools: veyra_remember, veyra_recall, veyra_inspect, veyra_forget, veyra_promote, veyra_feedback, veyra_recurrence, veyra_health, veyra_code_status, veyra_change_impact, veyra_stale_ledger, veyra_graph.',
      'Use Veyra as an assistant, not as truth.',
      '',
      'HARD RULE — FIRST ACTION ON A NON-TRIVIAL ENGINEERING TASK:',
      'Before writing, searching, or editing any code for a new task, call veyra_recall once with a targeted query about the task.',
      'Non-trivial means: bug fix, feature work, refactor, architecture change, dependency choice, or debugging of unexpected behavior.',
      'A recall snapshot may be injected automatically, but it is keyword-matched and may miss the task topic — it NEVER substitutes for your own targeted veyra_recall call.',
      'Only skip this call when the task is trivial (typo, formatting-only edit, pure boilerplate) or you have already recalled for this task in this session.',
      'If recall returns nothing applicable, proceed with normal work immediately.',
    ].join('\n')

    host.dispose()

    console.log(JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'SessionStart',
        additionalContext: guidance,
      },
    }))
  } catch (err) {
    console.error('[veyra-session-start] host creation failed:', err.message)
    console.log(JSON.stringify({}))
  }
}

main()