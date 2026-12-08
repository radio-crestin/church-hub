import sqlite3InitModule from '@sqlite.org/sqlite-wasm'

import { DatabaseHeldError } from './database'
import { withLegacyPool } from './legacyPool'
import { churchDatabaseFile, churchKey, poolName } from './serverNames'
import { createLogger } from '../../../../../server/src/utils/logger'

const logger = createLogger('browser-server')

/** Deletes the church's own pool, its database in it. */
async function removePool(churchId: string): Promise<void> {
  // A browser without OPFS kept nothing.
  if (!navigator.storage?.getDirectory) return
  const root = await navigator.storage.getDirectory()
  try {
    await root.removeEntry(`.${poolName(churchKey(churchId))}`, {
      recursive: true,
    })
  } catch (error) {
    if (!(error instanceof DOMException && error.name === 'NotFoundError')) {
      throw error
    }
  }
}

/**
 * Deletes what this browser keeps of a church: its pool, and its database
 * in the old shared pool if it was never moved out. False while a tab of
 * an older version holds that pool: it is left for a later start. The
 * caller holds the church's server lock, so no tab has its files open.
 */
export async function forgetChurchFiles(churchId: string): Promise<boolean> {
  try {
    await withLegacyPool(await sqlite3InitModule(), (legacy) => {
      legacy.unlink(churchDatabaseFile(churchId))
    })
    await removePool(churchId)
    return true
  } catch (error) {
    if (!(error instanceof DatabaseHeldError)) {
      logger.warning(`The church's database was not deleted: ${error}`)
    }
    return false
  }
}
