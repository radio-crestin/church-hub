import type { Database } from 'bun:sqlite'
import { KNOWN_FIELDS } from '../../service/sync/unknown-fields/knownNames'
import { tableExists } from '../tableExists'

/**
 * Before v0.1.128 the app kept no list of what it knew of a church's data
 * (`sync_known_names`). What the version that last opened this data knew
 * shows in the tables it left: `sync_versions` came with cloud sync
 * (v0.1.107), which writes every field but the kept versions, and
 * `sync_other_versions` with those (v0.1.119). None of them read all the
 * church's settings an older one had skipped. Once, before the sync's own
 * steps make their tables; a new install has nothing to note.
 */
export function noteNamesKnownBefore(db: Database): void {
  if (tableExists(db, 'sync_known_names')) return
  const syncs = tableExists(db, 'sync_state')
  const syncsCloud = tableExists(db, 'sync_versions')
  const keepsVersions = tableExists(db, 'sync_other_versions')
  db.transaction(() => {
    db.run(`CREATE TABLE sync_known_names (
      transport TEXT PRIMARY KEY,
      names TEXT NOT NULL
    )`)
    if (!syncs) return
    const names = KNOWN_FIELDS.filter(
      ({ name, isLater }) =>
        !isLater ||
        keepsVersions ||
        (syncsCloud && !name.endsWith('.otherVersions')),
    ).map(({ name }) => name)
    for (const transport of ['cloud', 'drive']) {
      db.query(
        'INSERT INTO sync_known_names (transport, names) VALUES (?, ?)',
      ).run(transport, JSON.stringify(names))
    }
  })()
}
