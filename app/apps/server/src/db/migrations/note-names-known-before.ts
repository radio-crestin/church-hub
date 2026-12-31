import type { Database } from 'bun:sqlite'
import { KNOWN_FIELDS } from '../../service/sync/unknown-fields/knownNames'
import { tableExists } from '../tableExists'

/**
 * Before v0.1.128 the app kept no list of what it had read of a church's
 * data (`sync_known_names`). What it had shows in the tables it left: with
 * cloud sync (`sync_versions`, v0.1.107) came every field but the versions
 * kept with a row. Those came later (v0.1.119), and an app updated to them
 * never read again what it had skipped before; nor any setting it had
 * skipped. Once, before the sync's own steps make their tables; a new
 * install has nothing to note.
 */
export function noteNamesKnownBefore(db: Database): void {
  if (tableExists(db, 'sync_known_names')) return
  const syncs = tableExists(db, 'sync_state')
  const syncsCloud = tableExists(db, 'sync_versions')
  db.transaction(() => {
    db.run(`CREATE TABLE sync_known_names (
      transport TEXT PRIMARY KEY,
      names TEXT NOT NULL
    )`)
    if (!syncs) return
    const names = KNOWN_FIELDS.filter(
      ({ name, isLater }) =>
        !isLater || (syncsCloud && !name.endsWith('.otherVersions')),
    ).map(({ name }) => name)
    for (const transport of ['cloud', 'drive']) {
      db.query(
        'INSERT INTO sync_known_names (transport, names) VALUES (?, ?)',
      ).run(transport, JSON.stringify(names))
    }
  })()
}
