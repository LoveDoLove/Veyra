/**
 * Veyra — MCP Server for Claude Code
 * Implements Model Context Protocol over stdio using Node.js standard library.
 * Exposes the full Veyra tool suite (recall, remember, inspect, forget, promote, feedback, recurrence, health, code_status, change_impact, stale_ledger, graph).
 */

import readline from 'node:readline'
import { readFileSync } from 'node:fs'
import { openEphemeralStore } from './store.mjs'
import { recall, inspect } from './retrieve.mjs'
import { remember, promote } from './learn.mjs'
import { forget as lifecycleForget } from './lifecycle.mjs'
import { recordFeedback, detectRecurrence } from './feedback.mjs'
import { memoryHealth } from './health.mjs'
import { isCodeIntelligenceAvailable } from './cbm-bridge.mjs'
import { findAffectedMemories, buildStaleReviewCandidate } from './code/linking.mjs'
import { localGraph } from './graph.mjs'

const store = openEphemeralStore()

const TOOLS = [
  {
    name: 'veyra_recall',
    description: 'Unified hybrid search across Veyra memory knowledge base.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search query' },
        limit: { type: 'number', description: 'Max results' }
      },
      required: ['query']
    }
  },
  {
    name: 'veyra_remember',
    description: 'Keep durable engineering knowledge or RAG knowledge.',
    inputSchema: {
      type: 'object',
      properties: {
        content: { type: 'string', description: 'Knowledge or lesson content' },
        kind: { type: 'string', description: 'Record kind' }
      },
      required: ['content']
    }
  },
  {
    name: 'veyra_inspect',
    description: 'Read one record with deep provenance, causal facets, and relations.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Record ID' }
      },
      required: ['id']
    }
  },
  {
    name: 'veyra_forget',
    description: 'Soft-forget a record from recall.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Record ID' },
        reason: { type: 'string', description: 'Reason for forgetting' }
      },
      required: ['id']
    }
  },
  {
    name: 'veyra_promote',
    description: 'Change standing; canonical requires explicit=true.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Record ID' },
        authority: { type: 'string', description: 'Target authority (derived / canonical)' }
      },
      required: ['id', 'authority']
    }
  },
  {
    name: 'veyra_feedback',
    description: 'Report a real application outcome; success strengthens, failure records history.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Record ID' },
        outcome: { type: 'string', description: 'Outcome (success / failure)' }
      },
      required: ['id', 'outcome']
    }
  },
  {
    name: 'veyra_recurrence',
    description: 'Detect recurring root cause, symptom, or failed approach.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Recurrence query' }
      },
      required: ['query']
    }
  },
  {
    name: 'veyra_health',
    description: 'Read-only memory-health categories and maintenance findings.',
    inputSchema: { type: 'object', properties: {} }
  },
  {
    name: 'veyra_code_status',
    description: 'Freshness of Code Intelligence for a repository.',
    inputSchema: { type: 'object', properties: {} }
  },
  {
    name: 'veyra_change_impact',
    description: 'Determine which memories a code change may affect.',
    inputSchema: {
      type: 'object',
      properties: {
        files: { type: 'array', items: { type: 'string' }, description: 'Changed file paths' }
      },
      required: ['files']
    }
  },
  {
    name: 'veyra_stale_ledger',
    description: 'Review ledger of memories whose anchors no longer resolve.',
    inputSchema: { type: 'object', properties: {} }
  },
  {
    name: 'veyra_graph',
    description: 'Retrieve local graph neighborhood around a memory ID.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Memory record ID' },
        hops: { type: 'number', description: 'Traversal depth' }
      },
      required: ['id']
    }
  }
]

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
  terminal: false
})

function packageVersion() {
  try {
    const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
    return typeof pkg.version === 'string' && pkg.version ? pkg.version : 'dev'
  } catch {
    return 'dev'
  }
}

rl.on('line', async (line) => {
  if (!line.trim()) return
  let msg = null
  try {
    msg = JSON.parse(line)
    const { id, method, params } = msg

    if (method === 'initialize') {
      sendResponse(id, {
        protocolVersion: '2024-11-05',
        capabilities: { tools: {}, resources: {} },
        serverInfo: { name: 'veyra-mcp', version: packageVersion() }
      })
    } else if (method === 'notifications/initialized') {
      // no-op
    } else if (method === 'tools/list') {
      sendResponse(id, { tools: TOOLS })
    } else if (method === 'tools/call') {
      const args = params?.arguments || {}
      const name = params?.name
      let resultText = ''

      if (name === 'veyra_recall' || name === 'veyra_search') {
        const results = recall({ projectStore: store, query: args.query, limit: args.limit || 5 })
        resultText = JSON.stringify(results, null, 2)
      } else if (name === 'veyra_remember') {
        const rec = remember(store, null, {
          title: (args.content || '').slice(0, 80),
          body: args.content || '',
          kind: args.kind || 'memory',
          authority: 'derived',
          validation: 'verified',
          projectId: 'default'
        })
        resultText = JSON.stringify({ ok: true, record: rec }, null, 2)
      } else if (name === 'veyra_inspect') {
        const item = inspect({ projectStore: store, id: args.id })
        resultText = JSON.stringify(item, null, 2)
      } else if (name === 'veyra_forget') {
        const res = lifecycleForget(store, args.id, args.reason || 'user request')
        resultText = JSON.stringify(res, null, 2)
      } else if (name === 'veyra_promote') {
        const res = promote(store, args.id, args.authority || 'derived', Boolean(args.explicit))
        resultText = JSON.stringify(res, null, 2)
      } else if (name === 'veyra_feedback') {
        const res = recordFeedback(store, args.id, args.outcome === 'success')
        resultText = JSON.stringify(res, null, 2)
      } else if (name === 'veyra_recurrence') {
        const res = detectRecurrence(store, args.query)
        resultText = JSON.stringify(res, null, 2)
      } else if (name === 'veyra_health') {
        const res = memoryHealth(store)
        resultText = JSON.stringify(res, null, 2)
      } else if (name === 'veyra_code_status') {
        const res = isCodeIntelligenceAvailable()
        resultText = JSON.stringify({ available: res }, null, 2)
      } else if (name === 'veyra_change_impact') {
        const res = findAffectedMemories(store, args.files || [])
        resultText = JSON.stringify(res, null, 2)
      } else if (name === 'veyra_stale_ledger') {
        const candidates = store.list({ limit: 100 }).map(r => buildStaleReviewCandidate(store, r)).filter(Boolean)
        resultText = JSON.stringify(candidates, null, 2)
      } else if (name === 'veyra_graph') {
        const graph = localGraph({
          projectStore: store,
          id: args.id,
          hops: args.hops || 1
        })
        resultText = JSON.stringify(graph, null, 2)
      } else {
        throw new Error(`Unknown tool: ${name}`)
      }

      sendResponse(id, {
        content: [{ type: 'text', text: resultText }]
      })
    } else if (method === 'resources/list') {
      sendResponse(id, {
        resources: [
          { uri: 'veyra://memory/active', name: 'Active Project Memories', mimeType: 'application/json' }
        ]
      })
    } else if (id != null) {
      sendError(id, -32601, `Method not found: ${method}`)
    }
  } catch (err) {
    if (msg && msg.id != null) {
      sendError(msg.id, -32603, err.message)
    }
  }
})

function sendResponse(id, result) {
  process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, result }) + '\n')
}

function sendError(id, code, message) {
  process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, error: { code, message } }) + '\n')
}
