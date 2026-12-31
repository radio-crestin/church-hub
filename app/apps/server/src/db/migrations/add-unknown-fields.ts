import type { Database } from 'bun:sqlite'
import { SYNCED_TABLES } from '../../service/sync/syncedTables'

/**
 * What lets versions of the app that know different things sync one church
 * (service/sync/unknown-fields): what this version doesn't know of a row the
 * church has, kept beside it (`sync_unknown_fields`), and what the church's
 * row leaves out of what this version knows (`sync_left_out`); both gone with
 * the row. Runs after the sync tables.
 */
export function addUnknownFields(db: Database): void {
  db.transaction(() => {
    db.run(`CREATE TABLE IF NOT EXISTS sync_unknown_fields (
      entity_type TEXT NOT NULL,
      entity_uuid TEXT NOT NULL,
      fields TEXT NOT NULL,
      PRIMARY KEY (entity_type, entity_uuid)
    )`)
    db.run(`CREATE TABLE IF NOT EXISTS sync_left_out (
      entity_type TEXT NOT NULL,
      entity_uuid TEXT NOT NULL,
      names TEXT NOT NULL,
      PRIMARY KEY (entity_type, entity_uuid)
    )`)
    for (const { entityType, table, uuidColumn } of SYNCED_TABLES) {
      const name = `sync_unknown_trg_${table}_ad`
      db.run(`DROP TRIGGER IF EXISTS ${name}`)
      db.run(`CREATE TRIGGER ${name} AFTER DELETE ON ${table}
        BEGIN
          DELETE FROM sync_unknown_fields
            WHERE entity_type = '${entityType}' AND entity_uuid = OLD.${uuidColumn};
          DELETE FROM sync_left_out
            WHERE entity_type = '${entityType}' AND entity_uuid = OLD.${uuidColumn};
        END`)
    }
  })()
}
