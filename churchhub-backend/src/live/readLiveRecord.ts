import type { SyncStore } from '../sync/state/ChurchState'
import { openJson } from '../sync/state/openJson'
import { LIVE_STATE_INFO, liveStateKey } from './liveStateKey'
import type { LiveRecord } from './types'

/** The church's persisted live state and its ETag, or null when none was saved. */
export async function readLiveRecord(
  store: SyncStore,
  churchId: string
): Promise<{ record: LiveRecord; etag: string } | null> {
  const object = await store.states.get(liveStateKey(churchId))
  if (!object) return null
  return {
    record: await openJson<LiveRecord>(object.bytes, churchId, store.secret, LIVE_STATE_INFO),
    etag: object.etag,
  }
}
