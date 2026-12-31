import type { Database } from 'bun:sqlite'
import { KNOWN_FIELDS } from '../../service/sync/unknown-fields/knownNames'
import { tableExists } from '../tableExists'

/**
 * Whether a version older than the one that brought `table` synced this data
 * first: each version makes its tables before the sync's own, so one that
 * stands after them came with a later update.
 */
const syncedBefore = (db: Database, table: string): boolean =>
  db
    .query<unknown, [string]>(
      `SELECT 1 FROM sqlite_master synced, sqlite_master later
        WHERE synced.name = 'sync_state' AND later.name = ?
          AND synced.rowid < later.rowid`,
    )
    .get(table) !== null

/**
 * Before v0.1.128 the app kept no list of what it had read of a church's
 * data (`sync_known_names`), and never read again what an older version had
 * skipped. So this data may lack whatever the first version that synced it
 * didn't know: before v0.1.119 (`song_music_links`) the versions kept with a
 * row, before v0.1.109 (`seeded_defaults`) any later field, and in all of
 * them a setting. An account's email counts as read once the last version
 * knew accounts (cloud sync, v0.1.107): one removed there, and not sent yet,
 * must not come back. Once, before the sync's own steps make their tables; a
 * new install has nothing to note.
 */
export function noteNamesKnownBefore(db: Database): void {
  if (tableExists(db, 'sync_known_names')) return
  const syncs = tableExists(db, 'sync_state')
  const knewAccounts = tableExists(db, 'sync_versions')
  const isRead = (name: string) =>
    name === 'user.email'
      ? knewAccounts
      : !syncedBefore(
          db,
          name.endsWith('.otherVersions')
            ? 'song_music_links'
            : 'seeded_defaults',
        )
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
