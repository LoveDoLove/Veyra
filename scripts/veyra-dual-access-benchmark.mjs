/**
 * Veyra Dual-Access Concurrency & Latency Benchmark
 * Measures SQLite read/write latency under simultaneous MCP tool simulation and HTTP graph queries.
 */

import { strict as assert } from 'node:assert'
import { performance } from 'node:perf_hooks'
import { openEphemeralStore } from '../src/store.mjs'
import { localGraph } from '../src/graph.mjs'

async function runBenchmark() {
  console.log('Starting Veyra Dual-Access Concurrency Benchmark...')

  const store = openEphemeralStore()

  // Seed initial records
  const records = []
  for (let i = 0; i < 50; i++) {
    const rec = store.put({
      title: `Memory Record ${i}`,
      kind: 'memory',
      authority: 'derived',
      validation: 'verified',
      confidence: 'high',
      projectId: 'test-proj',
    })
    records.push(rec)
  }

  const iterations = 200
  const startTime = performance.now()

  // Simulate concurrent agent writes (MCP tool) and browser reads (Graph projection)
  const promises = []
  for (let i = 0; i < iterations; i++) {
    // Write task (simulate veyra_remember)
    promises.push((async () => {
      const t0 = performance.now()
      store.put({
        title: `Concurrent Write ${i}`,
        kind: 'observation',
        authority: 'candidate',
        validation: 'unverified',
        projectId: 'test-proj',
      })
      return performance.now() - t0
    })())

    // Read/Graph task (simulate browser HTTP graph query / veyra_graph)
    promises.push((async () => {
      const t0 = performance.now()
      localGraph({
        projectStore: store,
        id: records[i % records.length].id,
        hops: 1,
      })
      return performance.now() - t0
    })())
  }

  const latencies = await Promise.all(promises)
  const totalDuration = performance.now() - startTime

  const avgLatency = latencies.reduce((a, b) => a + b, 0) / latencies.length
  const maxLatency = Math.max(...latencies)
  const minLatency = Math.min(...latencies)

  console.log('--- Benchmark Results ---')
  console.log(`Total Operations: ${iterations * 2}`)
  console.log(`Total Duration: ${totalDuration.toFixed(2)} ms`)
  console.log(`Average Latency: ${avgLatency.toFixed(2)} ms`)
  console.log(`Min Latency: ${minLatency.toFixed(2)} ms`)
  console.log(`Max Latency: ${maxLatency.toFixed(2)} ms`)

  assert(avgLatency < 5, 'Average latency should be under 5ms')
  console.log('Benchmark passed successfully.')
}

runBenchmark().catch((err) => {
  console.error('Benchmark failed:', err)
  process.exit(1)
})
