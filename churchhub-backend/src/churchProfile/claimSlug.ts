import type { SyncStore } from '../sync/state/ChurchState'
import { slugKeys } from './slugKeys'

/** `claimed`: it is the church's now; `own`: it was already; `taken`: another's. */
export type SlugClaim = 'claimed' | 'own' | 'taken'

/** The church a slug leads to, or null when nobody has it. */
export async function slugOwner(
  store: SyncStore,
  slug: string
): Promise<string | null> {
  const found = await store.states.get(slugKeys.slug(slug))
  if (!found) return null
  const { churchId } = JSON.parse(new TextDecoder().decode(found.bytes)) as {
    churchId: string
  }
  return churchId
}

/**
 * Takes `slug` for the church unless another has it: the marker is written
 * only when none exists (If-None-Match), so two owners racing for one slug
 * never both get it.
 */
export async function claimSlug(
  store: SyncStore,
  slug: string,
  churchId: string
): Promise<SlugClaim> {
  const written = await store.states.put(
    slugKeys.slug(slug),
    new TextEncoder().encode(JSON.stringify({ churchId })),
    {
      contentType: 'application/json',
      cacheControl: 'no-store',
      ifNoneMatch: '*',
    }
  )
  if (written) return 'claimed'
  return (await slugOwner(store, slug)) === churchId ? 'own' : 'taken'
}

/** Frees a slug the church no longer uses. */
export async function releaseSlug(store: SyncStore, slug: string): Promise<void> {
  await store.states.delete(slugKeys.slug(slug))
}
