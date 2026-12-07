import { hashToken } from '../hashToken'
import type { SyncStore } from '../state/ChurchState'
import { SyncError } from '../SyncError'

/** A sign-out that keeps losing the race to another gives up (503). */
const MAX_ATTEMPTS = 5

/**
 * Each Google account's web session generation, kept in the private store
 * (`sync-web-sessions/<hmac(sub)>`, JSON `{ generation }`; none yet: 0).
 * Every web session carries the generation it was made in, and renews only
 * while it is still the account's: a sign-out moves it on, which ends every
 * session of the account, in this browser and any other, a copied cookie
 * too.
 */
async function generationKey(store: SyncStore, sub: string): Promise<string> {
  return `sync-web-sessions/${await hashToken(`web-session:${sub}`, store.secret)}`
}

async function readStored(store: SyncStore, key: string) {
  const found = await store.states.get(key)
  if (!found) return { generation: 0, etag: null }
  const { generation } = JSON.parse(new TextDecoder().decode(found.bytes)) as {
    generation: number
  }
  return { generation, etag: found.etag }
}

/** The account's current generation: what a new session is made in. */
export async function currentSessionGeneration(store: SyncStore, sub: string): Promise<number> {
  return (await readStored(store, await generationKey(store, sub))).generation
}

/** Ends every web session of the account (compare-and-swap on the stored generation). */
export async function endWebSessions(store: SyncStore, sub: string): Promise<void> {
  const key = await generationKey(store, sub)
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const { generation, etag } = await readStored(store, key)
    const written = await store.states.put(
      key,
      new TextEncoder().encode(JSON.stringify({ generation: generation + 1 })),
      {
        contentType: 'application/json',
        cacheControl: 'no-store',
        ...(etag ? { ifMatch: etag } : { ifNoneMatch: '*' }),
      }
    )
    if (written !== null) return
  }
  throw new SyncError(503, 'busy', 'Try signing out again')
}
