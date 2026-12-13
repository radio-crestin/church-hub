import { hashToken } from '../hashToken'
import type { SyncStore } from '../state/ChurchState'
import { SyncError } from '../SyncError'

/** A sign-out that keeps losing the race to another gives up (503). */
const MAX_ATTEMPTS = 5

/**
 * Each account's session generation, by its verified email, kept in the
 * private store (`sync-web-sessions/<hmac(email)>`, JSON `{ generation }`;
 * none yet: 0). Every session carries the generation it was made in
 * (stampSession), and counts only while it is still the account's
 * (readSignedIn): a sign-out or a deletion moves it on, which ends every
 * session of the account, in this browser and any other, a copied cookie
 * too.
 */
async function generationKey(store: SyncStore, email: string): Promise<string> {
  return `sync-web-sessions/${await hashToken(`web-session:${email}`, store.secret)}`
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
export async function currentSessionGeneration(store: SyncStore, email: string): Promise<number> {
  return (await readStored(store, await generationKey(store, email))).generation
}

/** Ends every web session of the account (compare-and-swap on the stored generation). */
export async function endWebSessions(store: SyncStore, email: string): Promise<void> {
  const key = await generationKey(store, email)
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
