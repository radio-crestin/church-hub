import type { SyncStore } from '../sync/state/ChurchState'
import { SyncError } from '../sync/SyncError'

/**
 * A church's share made by current apps: `lib_` and 128 random bits, naming
 * nothing of the church. Which church owns it is kept apart, in the
 * service's private store; shares of released apps keep their
 * `<churchId>-<random>` ids (churchOfSource).
 */
const OWNED_ID = /^lib_[A-Za-z0-9_-]{22}$/

export const isOwnedLibraryId = (sourceId: string) => OWNED_ID.test(sourceId)

const ownerKey = (sourceId: string) => `library-owners/${sourceId}.json`
const PRIVATE = { contentType: 'application/json', cacheControl: 'no-store' }

/** The church that owns the share, or null before its first write. */
export async function readLibraryOwner(
  store: SyncStore,
  sourceId: string
): Promise<string | null> {
  const found = await store.states.get(ownerKey(sourceId))
  if (!found) return null
  return (JSON.parse(new TextDecoder().decode(found.bytes)) as { churchId: string })
    .churchId
}

/**
 * Records `churchId` as the share's owner, only if it has none yet: the
 * first write of a share claims it, and nobody can take it over after.
 */
export async function claimLibrary(
  store: SyncStore,
  sourceId: string,
  churchId: string
): Promise<void> {
  const claimed = await store.states.put(
    ownerKey(sourceId),
    new TextEncoder().encode(JSON.stringify({ churchId })),
    { ...PRIVATE, ifNoneMatch: '*' }
  )
  if (claimed === null && (await readLibraryOwner(store, sourceId)) !== churchId) {
    throw new SyncError(403, 'forbidden', 'This library belongs to another church')
  }
}

export async function forgetLibraryOwner(
  store: SyncStore,
  sourceId: string
): Promise<void> {
  await store.states.delete(ownerKey(sourceId))
}
