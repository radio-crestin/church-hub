import { JOINABLE_ROWS } from './joinableRows'
import { getRawDatabase } from '../../../db'
import type { SyncEntityType } from '../../../db/schema/sync'
import type { EntityVersion } from '../cloud/types'
import { dirtyKey } from '../mergeLibraries'

/**
 * The songs and programs deleted here, the deletion not sent yet, that
 * another device changed meanwhile (`remote`: the versions just read):
 * whoever changed one still needs it, so it stays.
 */
export function editedSinceDeletedHere(
  remote: ReadonlyMap<string, EntityVersion> = new Map(),
): Set<string> {
  const deletedHere = getRawDatabase()
    .query<{ type: SyncEntityType; uuid: string; version: number }, []>(
      `SELECT t.entity_type AS type, t.entity_uuid AS uuid, v.version
         FROM sync_tombstones t
         JOIN sync_versions v ON v.entity_type = t.entity_type
          AND v.entity_uuid = t.entity_uuid AND v.deleted = 0`,
    )
    .all()
  return new Set(
    deletedHere.flatMap(({ type, uuid, version }) => {
      const now = remote.get(dirtyKey(type, uuid))
      const isEdited = now && !now.deleted && now.version > version
      return JOINABLE_ROWS[type] && isEdited ? [dirtyKey(type, uuid)] : []
    }),
  )
}
