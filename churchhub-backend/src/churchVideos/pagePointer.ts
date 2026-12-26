import type { SyncStore } from '../sync/state/ChurchState'
import { videoKeys } from './videoKeys'

/** Which church a secret page's token was made for; null when none. */
export async function readPagePointer(store: SyncStore, token: string): Promise<string | null> {
  const found = await store.states.get(await videoKeys.byPage(token))
  if (!found) return null
  return (JSON.parse(new TextDecoder().decode(found.bytes)) as { churchId: string }).churchId
}

/** Remembers which church the new `token` opens the page of. */
export async function savePagePointer(store: SyncStore, token: string, churchId: string): Promise<void> {
  await store.states.put(
    await videoKeys.byPage(token),
    new TextEncoder().encode(JSON.stringify({ churchId })),
    { contentType: 'application/json', cacheControl: 'no-store' }
  )
}
