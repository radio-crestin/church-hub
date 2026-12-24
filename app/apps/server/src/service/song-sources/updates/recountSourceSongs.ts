import { readChangedSongs } from './changedSongsStore'
import { listLackingSongs } from './lackingSongsStore'
import { refreshPendingNotification } from './songSyncNotifications'
import { songsToAdd } from './songsToAdd'
import { getStoredSourceUpdates, saveSourceUpdates } from './sourceUpdatesStore'
import { findSongSource } from '../listSongSources'

/**
 * Counts a source's waiting songs again, after the user imported some in
 * Song discovery, so the counts and the notification stay right.
 */
export function recountSourceSongs(sourceId: string): void {
  const source = findSongSource(sourceId)
  const lacking = listLackingSongs(source)
  const fresh = songsToAdd(source).length
  const updates = getStoredSourceUpdates().map((update) =>
    update.sourceId === sourceId
      ? {
          ...update,
          newCount: fresh,
          similarCount: lacking.length - fresh,
          changedCount: readChangedSongs(sourceId).length,
        }
      : update,
  )
  saveSourceUpdates(updates)
  refreshPendingNotification(true)
}
