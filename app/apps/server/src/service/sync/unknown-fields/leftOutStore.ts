import { leftOutNames } from './leftOutNames'
import { getRawDatabase } from '../../../db'
import type { SyncEntityType } from '../../../db/schema/sync'
import { JOINABLE_ROWS } from '../join-edits/joinableRows'
import { dirtyKey } from '../mergeLibraries'
import type { LibraryAggregate } from '../types'

/**
 * Keeps, for each of the church's songs or programs just read or sent,
 * which later fields its row leaves out (leftOutNames). An edit here never
 * says those are empty (buildPushChanges): a device that holds something in
 * them would clear it, instead of sending it back (holdsMore).
 */
export function noteLeftOut(
  type: SyncEntityType,
  rows: LibraryAggregate[],
): void {
  if (!JOINABLE_ROWS[type] || rows.length === 0) return
  const noted = rows.map((row) => ({
    uuid: row.uuid,
    names: leftOutNames(type, row),
  }))
  const db = getRawDatabase()
  db.query(
    `DELETE FROM sync_left_out WHERE entity_type = ? AND entity_uuid IN (
       SELECT value ->> 'uuid' FROM json_each(?))`,
  ).run(type, JSON.stringify(noted))
  db.query(
    `INSERT INTO sync_left_out (entity_type, entity_uuid, names)
     SELECT ?, value ->> 'uuid', value -> 'names' FROM json_each(?)`,
  ).run(type, JSON.stringify(noted.filter(({ names }) => names.length > 0)))
}

/** The later fields the church's rows leave out, of `keys` (`type:uuid`). */
export function listLeftOut(
  keys: ReadonlySet<string>,
): Map<string, ReadonlySet<string>> {
  const rows = getRawDatabase()
    .query<
      { entity_type: string; entity_uuid: string; names: string },
      [string]
    >(
      `SELECT l.entity_type, l.entity_uuid, l.names FROM json_each(?) k
         JOIN sync_left_out l
           ON l.entity_type = substr(k.value, 1, instr(k.value, ':') - 1)
          AND l.entity_uuid = substr(k.value, instr(k.value, ':') + 1)`,
    )
    .all(JSON.stringify([...keys]))
  return new Map(
    rows.map((row) => [
      dirtyKey(row.entity_type, row.entity_uuid),
      new Set(JSON.parse(row.names) as string[]),
    ]),
  )
}
