import { setImmediate as nextTurn } from 'node:timers/promises'

import { applySourcePending, type SyncedSongs } from './applySourcePending'
import { countWaitingSongs } from './countWaitingSongs'
import { recordSyncedNotification, toChanges } from './songSyncNotifications'
import {
  getOffSourceIds,
  getStoredSourceUpdates,
  saveSourceUpdates,
} from './sourceUpdatesStore'
import type { SourceSongChanges } from './types'
import { deleteNotificationsOfKind } from '../../notifications'
import { clearSearchCache } from '../../songs'
import { listSongSources } from '../listSongSources'

/**
 * The user's approval: syncs every source's waiting new songs and updates
 * (see applySourcePending), letting the app's other requests in between two
 * bulk writes. Returns what changed.
 */
export async function syncPendingSongs(): Promise<SourceSongChanges[]> {
  const sources = new Map(listSongSources().map((s) => [s.id, s]))
  const off = new Set(getOffSourceIds())
  const changes: SourceSongChanges[] = []
  for (const update of getStoredSourceUpdates()) {
    const source = sources.get(update.sourceId)
    const waiting = update.newCount > 0 || update.changedCount > 0
    if (!source || !waiting || off.has(update.sourceId)) continue
    const synced: SyncedSongs = { added: [], updated: [] }
    await applySourcePending(source, synced, () => nextTurn())
    changes.push(toChanges(source, synced))
    saveSourceUpdates(
      getStoredSourceUpdates().map((stored) =>
        stored.sourceId === source.id
          ? {
              ...stored,
              ...countWaitingSongs(source),
              imported: synced.added.length,
              updated: synced.updated.length,
            }
          : stored,
      ),
    )
  }
  recordSyncedNotification(`songs-synced:${Date.now()}`, changes)
  deleteNotificationsOfKind('songs-pending')
  clearSearchCache()
  return changes
}
