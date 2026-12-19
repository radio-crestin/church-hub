import type { DatabaseSync } from 'node:sqlite'

/**
 * Changes the database as an older version left it, not as an edit of the
 * church's: the sync triggers stay quiet, so no row is dated now or queued.
 * A permission removed with them on dates its account now, and an update's
 * grant then leaves the account as the church edited it.
 */
export function asOlderVersion(db: DatabaseSync, change: () => void): void {
  db.exec('UPDATE sync_state SET applying = 1 WHERE id = 1')
  try {
    change()
  } finally {
    db.exec('UPDATE sync_state SET applying = 0 WHERE id = 1')
  }
}
