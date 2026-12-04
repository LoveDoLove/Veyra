/**
 * Veyra — MCP Server for Claude Code
 * Implements Model Context Protocol over stdio using Node.js standard library.
 */

import readline from 'node:readline'
import { openEphemeralStore } from './store.mjs'
import { recall } from './retrieve.mjs'
import { localGraph } from './graph.mjs'

const store = openEphemeralStore()

const TOOLS = [
  {
    name: 'veyra_search',
    description: 'Search Veyra memory knowledge base and DSH store.',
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
    description: 'Store an engineering lesson or decision into Veyra memory.',
    inputSchema: {
      type: 'object',
      properties: {
        content: { type: 'string', description: 'Lesson or decision content' },
        kind: { type: 'string', description: 'Record kind' }
      },
      required: ['content']
    }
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

rl.on('line', async (line) => {
  if (!line.trim()) return
  try {
    const msg = JSON.parse(line)
    const { id, method, params } = msg

    if (method === 'initialize') {
      sendResponse(id, {
        protocolVersion: '2024-11-05',
        capabilities: { tools: {}, resources: {} },
        serverInfo: { name: 'veyra-mcp', version: '0.8.1' }
      })
    } else if (method === 'notifications/initialized') {
      // no-op
    } else if (method === 'tools/list') {
      sendResponse(id, { tools: TOOLS })
    } else if (method === 'tools/call') {
      const { name, arguments: args } = params || {}
      let resultText = ''

      if (name === 'veyra_search') {
        const results = recall({ projectStore: store, query: args.query, limit: args.limit || 5 })
        resultText = JSON.stringify(results, null, 2)
      } else if (name === 'veyra_remember') {
        const rec = store.put({
          title: args.content.slice(0, 80),
          body: args.content,
          kind: args.kind || 'memory',
          authority: 'derived',
          validation: 'verified',
          projectId: 'default'
        })
        resultText = JSON.stringify({ ok: true, id: rec.id }, null, 2)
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
    // ignore malformed JSON or handle gracefully
  }
})

function sendResponse(id, result) {
  process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, result }) + '\n')
}

function sendError(id, code, message) {
  process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, error: { code, message } }) + '\n')
}
