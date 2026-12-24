import type { SyncStore } from '../sync/state/ChurchState'
import { SyncError } from '../sync/SyncError'

/** What a public key (a video's, a secret page's) leads to. */
interface OwnerPointer {
  churchId: string
  /** The church took the video off the hub: its id is never used again. */
  isRemoved?: true
}

const HEADERS = { contentType: 'application/json', cacheControl: 'no-store' }
const bytes = (pointer: OwnerPointer) => new TextEncoder().encode(JSON.stringify(pointer))

async function readPointer(store: SyncStore, key: string): Promise<OwnerPointer | null> {
  const found = await store.states.get(key)
  return found && (JSON.parse(new TextDecoder().decode(found.bytes)) as OwnerPointer)
}

/** Which church `key` belongs to; null when none, or once removed. */
export async function readOwner(store: SyncStore, key: string): Promise<string | null> {
  const pointer = await readPointer(store, key)
  return pointer && !pointer.isRemoved ? pointer.churchId : null
}

/** Claims `key` for the church, or refuses: another church has it, or it was removed. */
export async function claimOwner(store: SyncStore, key: string, churchId: string): Promise<void> {
  if (await store.states.put(key, bytes({ churchId }), { ...HEADERS, ifNoneMatch: '*' })) return
  const pointer = await readPointer(store, key)
  if (pointer?.churchId !== churchId) {
    throw new SyncError(409, 'video_id_taken', 'Another church has this video id')
  }
  if (pointer.isRemoved) throw new SyncError(410, 'video_removed', 'This video was taken off the hub')
}

/**
 * Marks `key` removed for good: the church PC may still publish a change
 * of a video taken off while its livestream ran, and it must not come back.
 */
export async function markRemoved(store: SyncStore, key: string, churchId: string): Promise<void> {
  await store.states.put(key, bytes({ churchId, isRemoved: true }), HEADERS)
}
