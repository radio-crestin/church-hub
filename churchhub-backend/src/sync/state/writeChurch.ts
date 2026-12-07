import type { ChurchState, SyncStore } from './ChurchState'
import { forgetCachedChurch } from './churchCache'
import { churchStateKey } from './churchStateKey'
import { encryptState } from './encryptState'

/**
 * Saves the state only if nobody changed it since it was read at `etag`
 * (null: only if the church doesn't exist yet). Returns the new ETag, or
 * null when another write got there first. Either way the cached copy
 * (readCachedChurch) is dropped: it is no longer the latest.
 */
export async function writeChurch(
  store: SyncStore,
  state: ChurchState,
  etag: string | null
): Promise<string | null> {
  const sealed = await encryptState(state, store.secret)
  try {
    return await store.states.put(churchStateKey(state.id), sealed, {
      contentType: 'application/octet-stream',
      cacheControl: 'no-store',
      ...(etag === null ? { ifNoneMatch: '*' as const } : { ifMatch: etag }),
    })
  } finally {
    forgetCachedChurch(state.id)
  }
}
