import { getRawDatabase } from '../../../db'
import { dirtyKey } from '../mergeLibraries'
import type { LibraryAggregate } from '../types'

/**
 * How each row edited here was before its first edit not yet sent
 * (add-joined-edits.ts), by `entityType:uuid`.
 */
export function getEditBases(): Map<string, LibraryAggregate> {
  return new Map(
    getRawDatabase()
      .query<{ entity_type: string; entity_uuid: string; data: string }, []>(
        'SELECT entity_type, entity_uuid, data FROM sync_edit_bases',
      )
      .all()
      .map((row) => [
        dirtyKey(row.entity_type, row.entity_uuid),
        JSON.parse(row.data) as LibraryAggregate,
      ]),
  )
}

/** The row as the church has it, which the edits here now stand on. */
export function setEditBase(entityType: string, row: LibraryAggregate): void {
  getRawDatabase()
    .query(
      `INSERT INTO sync_edit_bases (entity_type, entity_uuid, data)
       VALUES (?, ?, ?)
       ON CONFLICT (entity_type, entity_uuid) DO UPDATE SET data = excluded.data`,
    )
    .run(entityType, row.uuid, JSON.stringify(row))
}

/**
 * After a round sent its edits (`sent`): a row with nothing left to send
 * needs its base no more; one edited again meanwhile stands on what was
 * sent.
 */
export function settleEditBases(
  sent: { type: string; data?: LibraryAggregate }[],
): void {
  const db = getRawDatabase()
  db.run(
    `DELETE FROM sync_edit_bases WHERE NOT EXISTS (
       SELECT 1 FROM sync_pending p
        WHERE p.entity_type = sync_edit_bases.entity_type
          AND p.entity_uuid = sync_edit_bases.entity_uuid)`,
  )
  const left = getEditBases()
  if (left.size === 0) return
  for (const { type, data } of sent) {
    if (data && left.has(dirtyKey(type, data.uuid))) setEditBase(type, data)
  }
}

/** The church was let go: nothing is joined with it any more. */
export function clearEditBases(): void {
  getRawDatabase().run('DELETE FROM sync_edit_bases')
}
