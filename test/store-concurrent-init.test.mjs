/**
 * Regression coverage for the SQLite WAL initialization race.
 *
 * Two independent agents open the same room store at the same time. The
 * journal_mode switch needs exclusive access to a brand new database file.
 * A transient SQLITE_BUSY must be waited out, not reported as corruption.
 * Non-busy SQLite failures must still fail closed.
 */

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawn } from 'node:child_process'
import { DatabaseSync } from 'node:sqlite'
import { openEphemeralStore, closeAllStores } from '../src/store.mjs'

// The holder must be another process. Opening a store is synchronous, so an
// in-process timer cannot release the lock while the open call blocks.
async function holdExclusiveLock(dbPath, releaseAfterMs) {
  const script = `
const { DatabaseSync } = require('node:sqlite')
const db = new DatabaseSync(process.argv[1])
db.exec('BEGIN EXCLUSIVE')
process.stdout.write('locked\\n')
setTimeout(() => {
  try { db.exec('ROLLBACK') } catch {}
  try { db.close() } catch {}
  process.exit(0)
}, Number(process.argv[2]))
`
  const child = spawn(process.execPath, ['-e', script, dbPath, String(releaseAfterMs)], {
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  const exited = new Promise((resolve) => child.once('exit', resolve))
  await new Promise((resolve, reject) => {
    child.stdout.once('data', resolve)
    child.once('error', reject)
    exited.then(() => reject(new Error('lock holder exited before locking')))
  })
  return exited
}

test('openEphemeralStore waits out a brief exclusive lock during WAL initialization', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'veyra-wal-race-'))
  const dbPath = join(dir, 'memory.db')
  let waitForRelease

  try {
    waitForRelease = await holdExclusiveLock(dbPath, 150)
    let store
    try {
      store = openEphemeralStore(dbPath, { scope: 'project', projectId: 'wal-race' })
    } catch (err) {
      assert.fail(`SQLITE_BUSY must not be reported as corruption: ${err.message}`)
    }
    assert.equal(store.db.prepare('PRAGMA journal_mode').get()?.journal_mode, 'wal')
    await waitForRelease
  } finally {
    if (waitForRelease) await waitForRelease
    closeAllStores()
    rmSync(dir, { recursive: true, force: true })
  }
})

test('a non-busy SQLite error still fails closed as a corrupt store', () => {
  const dir = mkdtempSync(join(tmpdir(), 'veyra-wal-classify-'))
  const dbPath = join(dir, 'memory.db')
  writeFileSync(dbPath, 'GARBAGE_NOT_A_VALID_SQLITE_DATABASE_HEADER')

  try {
    const start = Date.now()
    assert.throws(
      () => openEphemeralStore(dbPath, { scope: 'project', projectId: 'wal-classify' }),
      /refuses to open corrupted store/,
    )
    assert.ok(Date.now() - start < 1000, 'unrelated SQLite errors must not enter the busy retry loop')
  } finally {
    closeAllStores()
    rmSync(dir, { recursive: true, force: true })
  }
})

function injectJournalFailure(errorFactory, calls) {
  const originalExec = DatabaseSync.prototype.exec
  const originalPrepare = DatabaseSync.prototype.prepare
  const failIfJournal = (sql, original, receiver, args) => {
    if (typeof sql !== 'string' || !sql.includes('journal_mode')) {
      return original.call(receiver, sql, ...args)
    }
    calls.count++
    throw errorFactory()
  }
  DatabaseSync.prototype.exec = function (sql, ...args) {
    return failIfJournal(sql, originalExec, this, args)
  }
  DatabaseSync.prototype.prepare = function (sql, ...args) {
    return failIfJournal(sql, originalPrepare, this, args)
  }
  return () => {
    DatabaseSync.prototype.exec = originalExec
    DatabaseSync.prototype.prepare = originalPrepare
  }
}

test('exhausted SQLITE_BUSY retries fail closed without calling a lock a corruption', () => {
  const dir = mkdtempSync(join(tmpdir(), 'veyra-wal-busy-exhausted-'))
  const dbPath = join(dir, 'memory.db')
  const calls = { count: 0 }
  const restore = injectJournalFailure(
    () => Object.assign(new Error('database is locked'), { errcode: 5 }),
    calls,
  )

  try {
    let message = ''
    try {
      openEphemeralStore(dbPath, { scope: 'project', projectId: 'wal-busy' })
    } catch (err) {
      message = err.message
    }
    assert.match(message, /cannot open store while another process holds a lock/)
    assert.doesNotMatch(message, /corrupted store/)
    assert.equal(calls.count, 8, 'retry budget must be bounded')
  } finally {
    restore()
    closeAllStores()
    rmSync(dir, { recursive: true, force: true })
  }
})

test('unrelated SQLite errors during journal setup are not retried', () => {
  const dir = mkdtempSync(join(tmpdir(), 'veyra-wal-unrelated-'))
  const dbPath = join(dir, 'memory.db')
  const calls = { count: 0 }
  const restore = injectJournalFailure(
    () => Object.assign(new Error('not a database'), { errcode: 26 }),
    calls,
  )

  try {
    assert.throws(
      () => openEphemeralStore(dbPath, { scope: 'project', projectId: 'wal-unrelated' }),
      /refuses to open corrupted store/,
    )
    assert.equal(calls.count, 1, 'only SQLITE_BUSY may be retried')
  } finally {
    restore()
    closeAllStores()
    rmSync(dir, { recursive: true, force: true })
  }
})
