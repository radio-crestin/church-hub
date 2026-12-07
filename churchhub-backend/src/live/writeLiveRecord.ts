import type { SyncStore } from '../sync/state/ChurchState'
import { sealJson } from '../sync/state/sealJson'
import { LIVE_STATE_INFO, liveStateKey } from './liveStateKey'
import type { LiveRecord } from './types'

/**
 * Saves the church's live state, sealed and bound to the church, only if
 * the object still has `etag` (null: only if there is none yet), as the
 * church states are written. The new ETag, or null when the condition failed.
 */
export async function writeLiveRecord(
  store: SyncStore,
  churchId: string,
  record: LiveRecord,
  etag: string | null
): Promise<string | null> {
  return store.states.put(
    liveStateKey(churchId),
    await sealJson(record, churchId, store.secret, LIVE_STATE_INFO),
    {
      contentType: 'application/octet-stream',
      cacheControl: 'no-store',
      ...(etag === null ? { ifNoneMatch: '*' as const } : { ifMatch: etag }),
    }
  )
}
