import { sourceSongUuid } from './sourceSongUuid'
import { getRawDatabase } from '../../../db'

/**
 * Of these songs of a source, those the church had and deleted, here or on
 * another of its computers: a sync never adds them back on its own.
 */
export function deletedSourceSongs(
  sourceId: string,
  sourceSongIds: readonly string[],
): Set<string> {
  const deleted = getRawDatabase().query(
    `SELECT 1 FROM sync_tombstones
      WHERE entity_type = 'song' AND entity_uuid = ?1
     UNION ALL
     SELECT 1 FROM sync_versions
      WHERE entity_type = 'song' AND entity_uuid = ?1 AND deleted = 1`,
  )
  return new Set(
    sourceSongIds.filter((id) => deleted.get(sourceSongUuid(sourceId, id))),
  )
}
