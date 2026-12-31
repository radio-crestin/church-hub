import { type Fields, SHAPES } from './shapes'
import { unknownOf } from './unknownOf'
import { getRawDatabase } from '../../../db'
import type { SyncEntityType } from '../../../db/schema/sync'
import { dirtyKey } from '../mergeLibraries'
import type { LibraryAggregate } from '../types'

/**
 * Keeps what this version doesn't know of a row the church has, as it was
 * read, beside the row here: it is sent back with the row's next edit.
 */
export function keepUnknownFields(
  entityType: SyncEntityType,
  row: LibraryAggregate,
): void {
  const unknown = unknownOf(SHAPES[entityType], row as unknown as Fields)
  const db = getRawDatabase()
  if (!unknown) {
    db.query(
      'DELETE FROM sync_unknown_fields WHERE entity_type = ? AND entity_uuid = ?',
    ).run(entityType, row.uuid)
    return
  }
  db.query(
    `INSERT INTO sync_unknown_fields (entity_type, entity_uuid, fields)
     VALUES (?, ?, ?)
     ON CONFLICT (entity_type, entity_uuid) DO UPDATE SET fields = excluded.fields`,
  ).run(entityType, row.uuid, JSON.stringify(unknown))
}

/**
 * What is kept beside the rows, by `entityType:uuid`: beside those of
 * `keys`, or every row's.
 */
export function listUnknownFields(
  keys?: ReadonlySet<string>,
): Map<string, Fields> {
  type Row = { entity_type: string; entity_uuid: string; fields: string }
  const db = getRawDatabase()
  const rows = keys
    ? db
        .query<Row, [string]>(
          `SELECT f.entity_type, f.entity_uuid, f.fields
             FROM json_each(?) k
             JOIN sync_unknown_fields f
               ON f.entity_type = substr(k.value, 1, instr(k.value, ':') - 1)
              AND f.entity_uuid = substr(k.value, instr(k.value, ':') + 1)`,
        )
        .all(JSON.stringify([...keys]))
    : db
        .query<Row, []>(
          'SELECT entity_type, entity_uuid, fields FROM sync_unknown_fields',
        )
        .all()
  return new Map(
    rows.map((row) => [
      dirtyKey(row.entity_type, row.entity_uuid),
      JSON.parse(row.fields) as Fields,
    ]),
  )
}
