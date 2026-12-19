import { Database } from 'bun:sqlite'

/**
 * Opens a backup's temp copy (snapshotDatabase) to clean it. A throwaway
 * file, checked (checkBackupCopy) before it is kept or sent: so no rollback
 * journal and no fsync per write, which made the VACUUM of a 100 MB copy
 * take 25 s instead of 1 s on a busy disk.
 */
export function openTempCopy(path: string): Database {
  const db = new Database(path)
  db.run('PRAGMA journal_mode = OFF')
  db.run('PRAGMA synchronous = OFF')
  return db
}
