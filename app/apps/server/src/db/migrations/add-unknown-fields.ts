import type { Database } from 'bun:sqlite'
import { SYNCED_TABLES } from '../../service/sync/syncedTables'

/**
 * What lets versions of the app that know different things sync one church
 * (service/sync/unknown-fields): what this version doesn't know of a row the
 * church has, kept beside it (`sync_unknown_fields`, gone with the row), and
 * what the version that last read the whole church knew
 * (`sync_known_names`). Runs after the sync tables.
 */
export function addUnknownFields(db: Database): void {
  db.transaction(() => {
    db.run(`CREATE TABLE IF NOT EXISTS sync_unknown_fields (
      entity_type TEXT NOT NULL,
      entity_uuid TEXT NOT NULL,
      fields TEXT NOT NULL,
      PRIMARY KEY (entity_type, entity_uuid)
    )`)
    db.run(`CREATE TABLE IF NOT EXISTS sync_known_names (
      transport TEXT PRIMARY KEY,
      names TEXT NOT NULL
    )`)
    for (const { entityType, table, uuidColumn } of SYNCED_TABLES) {
      const name = `sync_unknown_trg_${table}_ad`
      db.run(`DROP TRIGGER IF EXISTS ${name}`)
      db.run(`CREATE TRIGGER ${name} AFTER DELETE ON ${table}
        BEGIN
          DELETE FROM sync_unknown_fields
            WHERE entity_type = '${entityType}' AND entity_uuid = OLD.${uuidColumn};
        END`)
    }
  })()
}
