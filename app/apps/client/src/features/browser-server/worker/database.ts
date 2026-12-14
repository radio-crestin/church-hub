import sqlite3InitModule from '@sqlite.org/sqlite-wasm'

import { configureShim } from './shims/bunSqlite'
import {
  closeDatabase,
  connectDatabase,
  getRawDatabase,
  initializeDatabase,
  reopenDatabase,
} from './shims/connection'
import { createLogger } from '../../../../../server/src/utils/logger'

const logger = createLogger('browser-server')

type Sqlite3 = Awaited<ReturnType<typeof sqlite3InitModule>>
type Pool = Awaited<ReturnType<Sqlite3['installOpfsSAHPoolVfs']>>

/** sqlite-wasm and the OPFS pool of the database (null: none, memory only). */
export interface Storage {
  sqlite3: Sqlite3
  pool: Pool | null
}

export type { Pool, Sqlite3 }

/** How long a start waits for the pool's files a closing page still holds. */
const POOL_BUSY_MS = 10_000
const POOL_RETRY_MS = 250

/**
 * Another tab holds the database's files, past the wait for a closing page:
 * a browser that can't share them between tabs (no Web Locks), or an older
 * version of the app still open.
 */
export class DatabaseHeldError extends Error {
  constructor() {
    super('church_hub_open_in_another_tab')
  }
}

/** Another worker (a page reloading, still closing) holds the pool's files. */
const isBusy = (error: unknown) =>
  error instanceof DOMException && error.name === 'NoModificationAllowedError'

/**
 * Opens the OPFS pool `name` (the `opfs-sahpool` VFS: no COOP/COEP headers
 * needed), once the page before this one (a reload, a tab handing the
 * server over) lets go of its files; a failed try keeps them (sqlite-wasm
 * would delete the pool). Throws DatabaseHeldError while they stay held,
 * and what else OPFS throws (an old or private browser has none).
 */
export async function installPool(sqlite3: Sqlite3, name: string) {
  const options = {
    name,
    initialCapacity: 4,
    preserveOnInitFailure: true,
    // Not in sqlite-wasm's types yet: a failed try is tried again.
    forceReinitIfPreviouslyFailed: true,
  }
  const deadline = Date.now() + POOL_BUSY_MS
  for (;;) {
    try {
      return await sqlite3.installOpfsSAHPoolVfs(options)
    } catch (error) {
      if (!isBusy(error)) throw error
      // Its files still held: never a second, empty database beside them.
      if (Date.now() >= deadline) throw new DatabaseHeldError()
      logger.debug(`The OPFS pool ${name} is still held elsewhere; waiting`)
      await new Promise((resolve) => setTimeout(resolve, POOL_RETRY_MS))
    }
  }
}

/**
 * Loads sqlite-wasm and the database's OPFS pool, `poolName`: each
 * database has its own, so tabs of different churches open theirs at once.
 * Without OPFS (an old or private browser), or no pool (the demo), the
 * database stays in memory for this visit.
 */
export async function openStorage(poolName: string | null): Promise<Storage> {
  const sqlite3 = await sqlite3InitModule()
  if (!poolName) return { sqlite3, pool: null }
  try {
    return { sqlite3, pool: await installPool(sqlite3, poolName) }
  } catch (error) {
    if (error instanceof DatabaseHeldError) throw error
    logger.warning(`No OPFS, the database stays in memory: ${error}`)
    return { sqlite3, pool: null }
  }
}

/**
 * Lets the database's files go, for the tab taking the server over: one
 * moved into memory saved to its file first (what it holds is kept), its
 * connection closed, then its pool's access handles released.
 */
export function releaseStorage(storage: Storage): void {
  saveMovedDatabase(storage)
  closeDatabase()
  storage.pool?.pauseVfs()
}

export function hasDatabaseFile(storage: Storage, file: string): boolean {
  return storage.pool?.getFileNames().includes(file) ?? false
}

/** A database in memory, holding `image` (an exported database) if given. */
function memoryDatabase(sqlite3: Sqlite3, image?: Uint8Array) {
  const db = new sqlite3.oo1.DB(':memory:')
  if (image) {
    const { capi, wasm } = sqlite3
    db.checkRc(
      capi.sqlite3_deserialize(
        db.pointer as number,
        'main',
        wasm.allocFromTypedArray(image),
        image.byteLength,
        image.byteLength,
        capi.SQLITE_DESERIALIZE_FREEONCLOSE |
          capi.SQLITE_DESERIALIZE_RESIZEABLE,
      ),
    )
  }
  return db
}

/**
 * Where `bun:sqlite`'s `new Database()` (or a connection reopening) opens
 * from now on: `file`, or memory (null), holding `image` if given.
 */
export function useDatabaseFile(
  storage: Storage,
  file: string | null,
  image?: Uint8Array,
): void {
  const { sqlite3, pool } = storage
  configureShim({
    open: () =>
      file && pool
        ? new pool.OpfsSAHPoolDb(file)
        : memoryDatabase(sqlite3, image),
    lastInsertRowid: (db) =>
      Number(sqlite3.capi.sqlite3_last_insert_rowid(db.pointer as number)),
    inTransaction: (db) =>
      sqlite3.capi.sqlite3_get_autocommit(db.pointer as number) === 0,
  })
}

/** The open database, as a database file's bytes. */
function exportDatabase(storage: Storage): Uint8Array {
  return storage.sqlite3.capi.sqlite3_js_db_export(
    getRawDatabase().wasm.pointer as number,
  )
}

/** The OPFS file the open database was moved into memory from, until saved back. */
let movedFrom: string | null = null

/**
 * Moves the open database, as it is, from its OPFS `file` into memory, its
 * connection with it (writeInMemory); saveMovedDatabase puts it back.
 */
export function moveToMemory(storage: Storage, file: string): void {
  useDatabaseFile(storage, null, exportDatabase(storage))
  reopenDatabase()
  movedFrom = file
}

/**
 * Writes the database built in memory to its OPFS file in one go and
 * moves its connection there: each commit on OPFS costs milliseconds, so a
 * first start (seeding, a first sync) is built in memory (T-170 spike).
 */
export function saveToFile(storage: Storage, pool: Pool, file: string): void {
  pool.importDb(file, exportDatabase(storage))
  useDatabaseFile(storage, file)
  reopenDatabase()
  movedFrom = null
}

/**
 * The database moved into memory, copied to its file as it is now and left
 * in memory (answerDurably); else nothing.
 */
export function persistMovedDatabase(storage: Storage): void {
  if (movedFrom && storage.pool) {
    storage.pool.importDb(movedFrom, exportDatabase(storage))
  }
}

/** The rows the open connection has changed since it opened. */
export function changesWritten(storage: Storage): number {
  return storage.sqlite3.capi.sqlite3_total_changes(
    getRawDatabase().wasm.pointer as number,
  )
}

/** The database moved into memory (moveToMemory), saved back to its file; else nothing. */
export function saveMovedDatabase(storage: Storage): void {
  if (movedFrom && storage.pool) saveToFile(storage, storage.pool, movedFrom)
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
