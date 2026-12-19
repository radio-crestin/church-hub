import { copyFile } from 'node:fs/promises'

import { Database } from 'bun:sqlite'

/**
 * Copies a database file that no connection has open yet (at startup, before
 * migrations): its write-ahead log is folded into the file first, so the
 * copy holds every committed change.
 */
export async function copyDatabaseFile(
  from: string,
  to: string,
): Promise<void> {
  const db = new Database(from)
  try {
    db.run('PRAGMA wal_checkpoint(TRUNCATE)')
  } finally {
    db.close()
  }
  await copyFile(from, to)
}
