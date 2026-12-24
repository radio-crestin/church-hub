import type { SyncStore } from '../sync/state/ChurchState'

/** Which church a public key (a video's, a secret page's) belongs to, or null. */
export async function readOwner(store: SyncStore, key: string): Promise<string | null> {
  const found = await store.states.get(key)
  if (!found) return null
  return (JSON.parse(new TextDecoder().decode(found.bytes)) as { churchId: string }).churchId
}

/** Claims `key` for the church; false when another church has it already. */
export async function claimOwner(store: SyncStore, key: string, churchId: string): Promise<boolean> {
  const saved = await store.states.put(key, new TextEncoder().encode(JSON.stringify({ churchId })), {
    contentType: 'application/json',
    cacheControl: 'no-store',
    ifNoneMatch: '*',
  })
  return saved !== null || (await readOwner(store, key)) === churchId
}
