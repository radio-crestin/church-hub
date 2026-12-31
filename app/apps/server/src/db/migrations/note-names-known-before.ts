import type { Database } from 'bun:sqlite'
import { KNOWN_FIELDS } from '../../service/sync/unknown-fields/knownNames'
import { tableExists } from '../tableExists'

/**
 * Whether a version before v0.1.109 synced this data: `seeded_defaults`,
 * which that one makes before the sync's own tables, stands after them.
 */
const syncedBeforeV109 = (db: Database): boolean =>
  db
    .query(
      `SELECT 1 FROM sqlite_master synced, sqlite_master seeded
        WHERE synced.name = 'sync_state' AND seeded.name = 'seeded_defaults'
          AND synced.rowid < seeded.rowid`,
    )
    .get() !== null

/**
 * Before v0.1.128 the app kept no list of what it had read of a church's
 * data (`sync_known_names`), and never read again what an older version had
 * skipped. So this data may lack whatever the first version that synced it
 * didn't know: every later field up to v0.1.109, after it only the versions
 * kept with a row (v0.1.119), and always the settings. An account's email
 * counts as read once the last version knew accounts (cloud sync, v0.1.107):
 * one removed there, and not sent yet, must not come back. Once, before the
 * sync's own steps make their tables; a new install has nothing to note.
 */
export function noteNamesKnownBefore(db: Database): void {
  if (tableExists(db, 'sync_known_names')) return
  const syncs = tableExists(db, 'sync_state')
  const knewAccounts = tableExists(db, 'sync_versions')
  const mayLackMore = syncedBeforeV109(db)
  const isRead = (name: string) =>
    name === 'user.email'
      ? knewAccounts
      : !mayLackMore && !name.endsWith('.otherVersions')
  db.transaction(() => {
    db.run(`CREATE TABLE sync_known_names (
      transport TEXT PRIMARY KEY,
      names TEXT NOT NULL
    )`)
    if (!syncs) return
    const names = KNOWN_FIELDS.filter(
      ({ name, isLater }) => !isLater || isRead(name),
    ).map(({ name }) => name)
    for (const transport of ['cloud', 'drive']) {
      db.query(
        'INSERT INTO sync_known_names (transport, names) VALUES (?, ?)',
      ).run(transport, JSON.stringify(names))
    }
  })()
}
