import type { Database } from 'bun:sqlite'
import { JOINED_TABLES } from '../../service/sync/join-edits/rowJsonSql'
import { SYNCED_TABLES } from '../../service/sync/syncedTables'

/** The events of a table that change a row it is part of. */
const EVENTS = [
  { on: 'INSERT', row: 'NEW', suffix: 'bi' },
  { on: 'UPDATE', row: 'OLD', suffix: 'bu' },
  { on: 'DELETE', row: 'OLD', suffix: 'bd' },
] as const

/**
 * Before the first edit here of a song or program the church's cloud has,
 * keeps how it was (`sync_edit_bases`): what both devices started from,
 * when another changed it too (service/sync/join-edits). A row already
 * edited and not yet sent keeps the one it has.
 */
function keepBase(
  { entityType, table, json }: (typeof JOINED_TABLES)[number],
  rowId: string,
): string {
  const named = `entity_type = '${entityType}' AND entity_uuid = s.uuid`
  return `
      INSERT INTO sync_edit_bases (entity_type, entity_uuid, data)
      SELECT '${entityType}', s.uuid, ${json}
        FROM ${table} s
       WHERE s.id = ${rowId}
         AND EXISTS (SELECT 1 FROM sync_versions WHERE ${named} AND deleted = 0)
         AND NOT EXISTS (SELECT 1 FROM sync_pending WHERE ${named})
         AND NOT EXISTS (SELECT 1 FROM sync_edit_bases WHERE ${named});`
}

/** Not while the sync writes what other devices changed (withTriggersSuppressed). */
const EDITED_HERE =
  'COALESCE((SELECT applying FROM sync_state WHERE id = 1), 0) = 0'

function baseTriggers(joined: (typeof JOINED_TABLES)[number]): string[] {
  const { entityType, table, parts } = joined
  const { editColumns, rowFilter } =
    SYNCED_TABLES.find((synced) => synced.entityType === entityType) ?? {}
  const columns = editColumns
    ? ` OF ${[...editColumns, 'updated_at'].join(', ')}`
    : ''
  const isSynced = (rowFilter ?? '1').replaceAll('R.', 'OLD.')
  return [
    `CREATE TRIGGER sync_base_trg_${table}_bu BEFORE UPDATE${columns} ON ${table}
     WHEN ${EDITED_HERE} AND ${isSynced}
     BEGIN ${keepBase(joined, 'OLD.id')} END`,
    ...parts.flatMap((part) =>
      EVENTS.map(
        ({ on, row, suffix }) =>
          `CREATE TRIGGER sync_base_trg_${part.table}_${suffix} BEFORE ${on} ON ${part.table}
     WHEN ${EDITED_HERE}
     BEGIN ${keepBase(joined, part.rowId.replaceAll('R.', `${row}.`))} END`,
      ),
    ),
    // Its other versions go with the row, wherever it was deleted.
    `CREATE TRIGGER sync_base_trg_${table}_ad AFTER DELETE ON ${table}
     BEGIN
      DELETE FROM sync_other_versions
        WHERE entity_type = '${entityType}' AND entity_uuid = OLD.uuid;
     END`,
  ]
}

/**
 * What joining the edits of two devices needs (service/sync/join-edits):
 * how a row was before it was edited here, and the versions kept with a
 * row whose same part was changed twice. The triggers are made again on
 * every start, like the sync's own (add-sync). Runs after the sync tables.
 */
export function addJoinedEdits(db: Database): void {
  db.transaction(() => {
    db.run(`CREATE TABLE IF NOT EXISTS sync_edit_bases (
      entity_type TEXT NOT NULL,
      entity_uuid TEXT NOT NULL,
      data TEXT NOT NULL,
      PRIMARY KEY (entity_type, entity_uuid)
    )`)
    db.run(`CREATE TABLE IF NOT EXISTS sync_other_versions (
      entity_type TEXT NOT NULL,
      entity_uuid TEXT NOT NULL,
      versions TEXT NOT NULL,
      PRIMARY KEY (entity_type, entity_uuid)
    )`)
    for (const statement of JOINED_TABLES.flatMap(baseTriggers)) {
      const name = statement.match(/CREATE TRIGGER (\S+)/)?.[1]
      db.run(`DROP TRIGGER IF EXISTS ${name}`)
      db.run(statement)
    }
  })()
}
