import type { ChurchState, SyncStore } from './ChurchState'
import { forgetCachedChurch, rememberCachedChurch } from './churchCache'
import { churchStateKey } from './churchStateKey'
import { noteChurchWritten } from './churchWrites'
import { encryptState } from './encryptState'

/**
 * Saves the state only if nobody changed it since it was read at `etag`
 * (null: only if the church doesn't exist yet). Returns the new ETag, or
 * null when another write got there first. The cached copy
 * (readCachedChurch) becomes the state written, or is dropped when the
 * write failed; a saved state is told to its listeners (onChurchWritten).
 */
export async function writeChurch(
  store: SyncStore,
  state: ChurchState,
  etag: string | null
): Promise<string | null> {
  const sealed = await encryptState(state, store.secret)
  let written: string | null = null
  try {
    written = await store.states.put(churchStateKey(state.id), sealed, {
      contentType: 'application/octet-stream',
      cacheControl: 'no-store',
      ...(etag === null ? { ifNoneMatch: '*' as const } : { ifMatch: etag }),
    })
    return written
  } finally {
    if (written === null) forgetCachedChurch(state.id)
    else {
      rememberCachedChurch({ state, etag: written })
      noteChurchWritten(state.id)
    }
  }
}
