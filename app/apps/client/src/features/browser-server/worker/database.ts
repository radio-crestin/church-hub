import sqlite3InitModule from '@sqlite.org/sqlite-wasm'

import { configureShim } from './shims/bunSqlite'
import {
  closeDatabase,
  connectDatabase,
  getRawDatabase,
  initializeDatabase,
} from './shims/connection'
import { createLogger } from '../../../../../server/src/utils/logger'

const logger = createLogger('browser-server')

type Sqlite3 = Awaited<ReturnType<typeof sqlite3InitModule>>
type Pool = Awaited<ReturnType<Sqlite3['installOpfsSAHPoolVfs']>>

/** sqlite-wasm and this browser's OPFS pool (null: none, memory only). */
export interface Storage {
  sqlite3: Sqlite3
  pool: Pool | null
}

const POOL_NAME = 'church-hub'

/** How long a start waits for the pool's files a closing page still holds. */
const POOL_BUSY_MS = 10_000
const POOL_RETRY_MS = 250

/** Another worker (a page reloading, still closing) holds the pool's files. */
const isBusy = (error: unknown) =>
  error instanceof DOMException && error.name === 'NoModificationAllowedError'

/**
 * Loads sqlite-wasm and the OPFS pool its databases live in (the
 * `opfs-sahpool` VFS: no COOP/COEP headers needed). The pool's files open
 * once the page before this one (a reload) lets go of them; a failed try
 * keeps them (sqlite-wasm would delete the pool). Without OPFS (an old or
 * private browser), or not `persistent` (the demo), databases stay in memory
 * for this visit.
 */
export async function openStorage(persistent = true): Promise<Storage> {
  const sqlite3 = await sqlite3InitModule()
  if (!persistent) return { sqlite3, pool: null }
  const options = {
    name: POOL_NAME,
    initialCapacity: 4,
    preserveOnInitFailure: true,
    // Not in sqlite-wasm's types yet: a failed try is tried again.
    forceReinitIfPreviouslyFailed: true,
  }
  const deadline = Date.now() + POOL_BUSY_MS
  for (;;) {
    try {
      const pool = await sqlite3.installOpfsSAHPoolVfs(options)
      return { sqlite3, pool }
    } catch (error) {
      if (isBusy(error) && Date.now() < deadline) {
        logger.debug('The OPFS pool is still held by a closing page; waiting')
        await new Promise((resolve) => setTimeout(resolve, POOL_RETRY_MS))
        continue
      }
      // Its files still held: never a second, empty database beside them.
      if (isBusy(error)) throw error
      logger.warning(`No OPFS, the database stays in memory: ${error}`)
      return { sqlite3, pool: null }
    }
  }
}

export function hasDatabaseFile(storage: Storage, file: string): boolean {
  return storage.pool?.getFileNames().includes(file) ?? false
}

/** Where `bun:sqlite`'s `new Database()` opens from now on (null: memory). */
export function useDatabaseFile(storage: Storage, file: string | null): void {
  const { sqlite3, pool } = storage
  configureShim({
    open: () =>
      file && pool
        ? new pool.OpfsSAHPoolDb(file)
        : new sqlite3.oo1.DB(':memory:'),
    lastInsertRowid: (db) =>
      Number(sqlite3.capi.sqlite3_last_insert_rowid(db.pointer as number)),
    inTransaction: (db) =>
      sqlite3.capi.sqlite3_get_autocommit(db.pointer as number) === 0,
  })
}

/**
 * Writes the database built in memory to its OPFS file in one go and
 * reopens it there: each commit on OPFS costs milliseconds, so a first
 * start (seeding, a first sync) is built in memory (T-170 spike).
 */
export async function saveToFile(
  storage: Storage,
  file: string,
): Promise<void> {
  if (!storage.pool) return
  const bytes = storage.sqlite3.capi.sqlite3_js_db_export(
    getRawDatabase().wasm.pointer as number,
  )
  closeDatabase()
  await storage.pool.importDb(file, bytes)
  useDatabaseFile(storage, file)
  connectDatabase()
}

/** sqlite found the file isn't a whole database: damaged, or not one. */
const isUnreadable = (error: unknown) =>
  /SQLITE_(CORRUPT|NOTADB)|malformed|not a database/i.test(String(error))

/**
 * Opens the database kept in `file`, `readFirst` reading it before its
 * migrations and seeds run: what it read, once the database answers. A
 * file sqlite can't read is deleted (null): the start builds a new one,
 * and a church reads its whole library again. Any other failure is thrown.
 */
export async function openDatabaseFile<T>(
  storage: Storage,
  file: string,
  readFirst: () => T,
): Promise<{ before: T } | null> {
  useDatabaseFile(storage, file)
  try {
    connectDatabase()
    const before = readFirst()
    closeDatabase()
    await initializeDatabase()
    return { before }
  } catch (error) {
    if (!isUnreadable(error)) throw error
    logger.warning(`${file} can't be read, starting it again: ${error}`)
    closeDatabase()
    storage.pool?.unlink(file)
    return null
  }
}
