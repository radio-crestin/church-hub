import { countWaitingSongs } from './countWaitingSongs'
import { refreshPendingNotification } from './songSyncNotifications'
import { getStoredSourceUpdates, saveSourceUpdates } from './sourceUpdatesStore'
import { findSongSource } from '../listSongSources'

/**
 * Counts a source's waiting songs again, after the user imported some in
 * Song discovery or turned the source on or off, so the counts and the
 * notification stay right.
 */
export function recountSourceSongs(sourceId: string): void {
  const waiting = countWaitingSongs(findSongSource(sourceId))
  const updates = getStoredSourceUpdates().map((update) =>
    update.sourceId === sourceId ? { ...update, ...waiting } : update,
  )
  saveSourceUpdates(updates)
  refreshPendingNotification(true)
}
