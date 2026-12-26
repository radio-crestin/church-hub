import { getRawDatabase } from '../../db'

export interface SyncUpdateEntry {
  id: number
  entityType: string
  entityUuid: string
  localId: number | null
  /** `two_versions`: both devices' versions are kept, to choose from. */
  changeKind:
    | 'added'
    | 'updated'
    | 'removed'
    | 'conflict'
    | 'two_versions'
    | 'rejected'
  title: string
  /** Device the change was made on, when the library file carried it. */
  sourceDevice: string | null
  /** For `rejected`: the permission its author lacked. */
  detail: string | null
  occurredAt: number
  seen: boolean
}

/**
 * Lists changes applied from other devices, newest first. With `unseenOnly`
 * the client uses this to render "new version" badges on songs and schedules.
 */
export function listSyncUpdates(options?: {
  unseenOnly?: boolean
  limit?: number
}): SyncUpdateEntry[] {
  const db = getRawDatabase()
  const limit = options?.limit ?? 100
  const where = options?.unseenOnly ? 'WHERE seen = 0' : ''

  return db
    .query<
      {
        id: number
        entity_type: string
        entity_uuid: string
        local_id: number | null
        change_kind: SyncUpdateEntry['changeKind']
        title: string
        source_device: string | null
        detail: string | null
        occurred_at: number
        seen: number
      },
      [number]
    >(
      `SELECT id, entity_type, entity_uuid, local_id, change_kind, title, source_device, detail, occurred_at, seen
         FROM sync_updates ${where} ORDER BY id DESC LIMIT ?`,
    )
    .all(limit)
    .map((row) => ({
      id: row.id,
      entityType: row.entity_type,
      entityUuid: row.entity_uuid,
      localId: row.local_id,
      changeKind: row.change_kind,
      title: row.title,
      sourceDevice: row.source_device,
      detail: row.detail,
      occurredAt: row.occurred_at,
      seen: row.seen === 1,
    }))
}

/**
 * Marks update entries as reviewed — all of them, or only those given (e.g.
 * when the user opens the affected song).
 */
export function markSyncUpdatesSeen(ids?: number[]): number {
  const db = getRawDatabase()
  if (!ids || ids.length === 0) {
    return db.query('UPDATE sync_updates SET seen = 1 WHERE seen = 0').run()
      .changes
  }
  const placeholders = ids.map(() => '?').join(', ')
  return db
    .query(`UPDATE sync_updates SET seen = 1 WHERE id IN (${placeholders})`)
    .run(...ids).changes
}
