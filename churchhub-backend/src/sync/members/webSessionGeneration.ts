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

/**
 * The stored record: the generation, and `forgotten` once the account was
 * deleted (the generation still counts, so its old sessions stay ended, yet
 * the address no longer counts as one that signed in: hasSignedIn).
 */
interface StoredGeneration {
  generation: number
  forgotten?: true
}

async function readStored(store: SyncStore, key: string) {
  const found = await store.states.get(key)
  if (!found) return { generation: 0, forgotten: false, etag: null }
  const { generation, forgotten } = JSON.parse(new TextDecoder().decode(found.bytes)) as StoredGeneration
  return { generation, forgotten: forgotten === true, etag: found.etag }
}

/** Writes the record only if nobody did since it was read at `etag` (null: none yet); false when that lost. */
async function writeStored(store: SyncStore, key: string, record: StoredGeneration, etag: string | null) {
  const written = await store.states.put(key, new TextEncoder().encode(JSON.stringify(record)), {
    contentType: 'application/json',
    cacheControl: 'no-store',
    ...(etag ? { ifMatch: etag } : { ifNoneMatch: '*' }),
  })
  return written !== null
}

/** The account's current generation (0 before its first sign-in). */
export async function currentSessionGeneration(store: SyncStore, email: string): Promise<number> {
  return (await readStored(store, await generationKey(store, email))).generation
}

/**
 * What a new session is made in: the current generation, its record
 * written at the first sign-in (and again at the first one after a
 * deletion, no longer forgotten).
 */
export async function sessionGenerationAtSignIn(store: SyncStore, email: string): Promise<number> {
  const key = await generationKey(store, email)
  const { generation, forgotten, etag } = await readStored(store, key)
  // A sign-in racing this one may write it first: the generation is the same either way.
  if (etag === null || forgotten) await writeStored(store, key, { generation }, etag)
  return generation
}

/** Whether the address has signed in here, and its account wasn't deleted since. */
export async function hasSignedIn(store: SyncStore, email: string): Promise<boolean> {
  const { forgotten, etag } = await readStored(store, await generationKey(store, email))
  return etag !== null && !forgotten
}

/**
 * Ends every web session of the account (compare-and-swap on the stored
 * generation); `forget` when the account is deleted (hasSignedIn).
 */
export async function endWebSessions(store: SyncStore, email: string, forget = false): Promise<void> {
  const key = await generationKey(store, email)
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const { generation, forgotten, etag } = await readStored(store, key)
    const record: StoredGeneration = { generation: generation + 1, ...((forget || forgotten) && { forgotten: true }) }
    if (await writeStored(store, key, record, etag)) return
  }
  throw new SyncError(503, 'busy', 'Try signing out again')
}
