import {
  DatabaseHeldError,
  installPool,
  type Pool,
  type Sqlite3,
  type Storage,
} from './database'
import { createLogger } from '../../../../../server/src/utils/logger'

const logger = createLogger('browser-server')

/**
 * Where every database of this browser lived before each had a pool of its
 * own: one pool, which only one tab could open.
 */
const LEGACY_POOL = 'church-hub'
/** Held for its life by a tab of an older version running that pool. */
const LEGACY_LOCK = 'church-hub-browser-server'

async function hasLegacyPool(): Promise<boolean> {
  try {
    const root = await navigator.storage.getDirectory()
    await root.getDirectoryHandle(`.${LEGACY_POOL}`)
    return true
  } catch {
    return false
  }
}

/** Opens the old pool, lets `use` work on it, then lets it go (or deletes it, empty). */
async function openLegacyPool(
  sqlite3: Sqlite3,
  use: (pool: Pool) => Promise<void> | void,
): Promise<void> {
  const pool = await installPool(sqlite3, LEGACY_POOL)
  await use(pool)
  const keepsDatabases = pool
    .getFileNames()
    .some((name) => name.endsWith('.db'))
  if (keepsDatabases) pool.pauseVfs()
  else await pool.removeVfs()
}

/**
 * Works on the old shared pool, when this browser still has one: under its
 * lock, so a tab of an older version still running it is never disturbed
 * (DatabaseHeldError then).
 */
export async function withLegacyPool(
  sqlite3: Sqlite3,
  use: (pool: Pool) => Promise<void> | void,
): Promise<void> {
  if (!(await hasLegacyPool())) return
  if (!('locks' in navigator)) return openLegacyPool(sqlite3, use)
  await navigator.locks.request(
    LEGACY_LOCK,
    { ifAvailable: true },
    async (lock) => {
      if (!lock) throw new DatabaseHeldError()
      await openLegacyPool(sqlite3, use)
    },
  )
}

/**
 * Moves `file` from the old shared pool into the database's own, once: a
 * church's database (or the guest's) kept before each had a pool of its
 * own opens as it was, its edits not yet sent included.
 */
export async function adoptLegacyDatabase(
  storage: Storage,
  file: string,
): Promise<void> {
  const { sqlite3, pool } = storage
  if (!pool || pool.getFileNames().includes(file)) return
  await withLegacyPool(sqlite3, async (legacy) => {
    if (!legacy.getFileNames().includes(file)) return
    await pool.importDb(file, legacy.exportFile(file))
    legacy.unlink(file)
    logger.info(`${file} moved to a pool of its own`)
  })
}
