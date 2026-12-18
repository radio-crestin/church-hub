import { COLLECTION_BY_TYPE } from './libraryCollections'
import type { LibraryCollectionKey } from './types'
import { getRawDatabase } from '../../db'
import type { SyncEntityType } from '../../db/schema/sync'

export interface PendingChangeEntry {
  entityType: SyncEntityType
  entityUuid: string
  /** Local row id (null if the row vanished between queueing and listing). */
  localId: number | null
  /** Display title of the changed entity. */
  title: string
  queuedAt: number
}

/** A pending row's local id and display title, by its sync identity. */
function titleQuery(entityType: SyncEntityType): string {
  const { table, uuidColumn, key } = COLLECTION_BY_TYPE[entityType]
  const title = TITLE_COLUMNS[key] ?? 'NULL'
  return `SELECT id, ${title} AS title FROM ${table} WHERE ${uuidColumn} = ?`
}

const TITLE_COLUMNS: Partial<Record<LibraryCollectionKey, string>> = {
  songs: 'title',
  categories: 'name',
  groups: 'canonical_title',
  schedules: 'title',
  tags: 'name',
  songBookmarks: '(SELECT title FROM songs WHERE songs.id = song_id)',
  songBookmarkNotes: 'content',
  bibleBookmarks: 'reference',
  bibleBookmarkNotes: 'content',
  playlists: 'name',
  settings: 'key',
  roles: 'name',
  users: 'name',
  chordVersions: '(SELECT title FROM songs WHERE songs.id = song_id)',
  chordChoices: '(SELECT title FROM songs WHERE songs.id = song_id)',
}

/**
 * The `limit` newest local changes waiting to be uploaded (the sync_pending
 * dirty set) with display titles — the preview in the "to send from this
 * computer" panel. A first upload queues the whole library, so callers ask
 * for a short page; `countPendingChanges` gives the totals. Deletions are not
 * listed: their tombstones upload on the next cycle and the entity no longer
 * exists to show.
 */
export function listPendingChanges(limit: number): PendingChangeEntry[] {
  const db = getRawDatabase()
  const types = Object.keys(COLLECTION_BY_TYPE) as SyncEntityType[]

  const rows = db
    .query<
      { entity_type: SyncEntityType; entity_uuid: string; queued_at: number },
      [...string[], number]
    >(
      `SELECT entity_type, entity_uuid, queued_at FROM sync_pending
        WHERE entity_type IN (${types.map(() => '?').join(', ')})
        ORDER BY queued_at DESC, seq DESC LIMIT ?`,
    )
    .all(...types, limit)

  return rows.map((row) => {
    const entity = db
      .query<{ id: number; title: string }, [string]>(
        titleQuery(row.entity_type),
      )
      .get(row.entity_uuid)
    return {
      entityType: row.entity_type,
      entityUuid: row.entity_uuid,
      localId: entity?.id ?? null,
      title: entity?.title ?? '',
      queuedAt: row.queued_at,
    }
  })
}
