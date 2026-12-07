import { COLLECTION_BY_TYPE } from './libraryCollections'
import { getRawDatabase } from '../../db'
import type { SyncEntityType } from '../../db/schema/sync'

export interface PendingChangeCounts {
  /** Every queued change of a kind the app syncs. */
  total: number
  /** Queued changes per kind; kinds with none are left out. */
  counts: Partial<Record<SyncEntityType, number>>
}

/**
 * How many local changes wait to be uploaded, per kind: one grouped COUNT on
 * sync_pending's primary key, so it stays cheap with thousands queued.
 */
export function countPendingChanges(): PendingChangeCounts {
  const rows = getRawDatabase()
    .query<{ entity_type: string; count: number }, []>(
      'SELECT entity_type, COUNT(*) AS count FROM sync_pending GROUP BY entity_type',
    )
    .all()

  const counts: PendingChangeCounts['counts'] = {}
  let total = 0
  for (const row of rows) {
    if (!(row.entity_type in COLLECTION_BY_TYPE)) continue
    counts[row.entity_type as SyncEntityType] = row.count
    total += row.count
  }
  return { total, counts }
}
