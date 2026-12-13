import { hashToken } from '../hashToken'
import type { SyncStore } from '../state/ChurchState'
import { SyncError } from '../SyncError'

/** A sign-out that keeps losing the race to another gives up (503). */
const MAX_ATTEMPTS = 5

/**
 * Each account's session generation, by its verified email, kept in the
 * private store (`sync-web-sessions/<hmac(email)>`, JSON `{ generation }`),
 * written at the account's first sign-in (so it also tells that the
 * address has signed in: hasSignedIn). Every session carries the
 * generation it was made in (stampSession), and counts only while it is
 * still the account's (readSignedIn): a sign-out or a deletion moves it
 * on, which ends every session of the account, in this browser and any
 * other, a copied cookie too.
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

/** The account's current generation (0 before its first sign-in). */
export async function currentSessionGeneration(store: SyncStore, email: string): Promise<number> {
  return (await readStored(store, await generationKey(store, email))).generation
}

/** What a new session is made in: the current generation, its record written at the first sign-in. */
export async function sessionGenerationAtSignIn(store: SyncStore, email: string): Promise<number> {
  const key = await generationKey(store, email)
  const { generation, etag } = await readStored(store, key)
  if (etag === null) {
    // A sign-in racing this one may write it first: either way it is 0.
    await store.states.put(key, new TextEncoder().encode(JSON.stringify({ generation: 0 })), {
      contentType: 'application/json',
      cacheControl: 'no-store',
      ifNoneMatch: '*',
    })
  }
  return generation
}

/** Whether the address has ever signed in here (its generation's record). */
export async function hasSignedIn(store: SyncStore, email: string): Promise<boolean> {
  return (await store.states.etag(await generationKey(store, email))) !== null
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
