import { applySourcePending, type SyncedSongs } from './applySourcePending'
import { countWaitingSongs } from './countWaitingSongs'
import { refreshPendingNotification } from './songSyncNotifications'
import {
  getOffSourceIds,
  getStoredSourceUpdates,
  saveSourceUpdates,
} from './sourceUpdatesStore'
import type { SongUpdatesHooks } from './types'
import { deleteNotificationsOfKind } from '../../notifications'
import { listSongSources } from '../listSongSources'

/**
 * The user's approval: syncs every source's waiting new songs, and its updates
 * unless `withChanged` is false (see applySourcePending).
 */
export async function syncWaitingSongs(
  hooks: SongUpdatesHooks,
  withChanged: boolean,
): Promise<void> {
  const sources = new Map(listSongSources().map((s) => [s.id, s]))
  const off = new Set(getOffSourceIds())
  for (const { sourceId } of getStoredSourceUpdates()) {
    const source = sources.get(sourceId)
    if (!source || off.has(sourceId)) continue
    const { newCount, changedCount } = countWaitingSongs(source)
    if (newCount === 0 && (changedCount === 0 || !withChanged)) continue
    const synced: SyncedSongs = { added: [], updated: [] }
    await applySourcePending(source, synced, hooks, { withChanged })
    const counts = {
      ...countWaitingSongs(source),
      imported: synced.added.length,
      updated: synced.updated.length,
    }
    await hooks.write(() =>
      saveSourceUpdates(
        getStoredSourceUpdates().map((stored) =>
          stored.sourceId === sourceId ? { ...stored, ...counts } : stored,
        ),
      ),
    )
  }
  await hooks.write(() =>
    withChanged
      ? deleteNotificationsOfKind('songs-pending')
      : refreshPendingNotification(true),
  )
}
