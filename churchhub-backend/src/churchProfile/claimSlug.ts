import type { SyncStore } from '../sync/state/ChurchState'
import { slugKeys } from './slugKeys'

/** `claimed`: it is the church's now; `own`: it was already; `taken`: another's. */
export type SlugClaim = 'claimed' | 'own' | 'taken'

/**
 * What a slug's marker says: the church it leads to, and whether it leads
 * only that church's devices there (`unlisted`: a slug from the PC's name,
 * never a public page or a search result).
 */
interface SlugMarker {
  churchId: string
  unlisted?: true
}

const encode = (marker: SlugMarker) =>
  new TextEncoder().encode(JSON.stringify(marker))

const MARKER_OPTIONS = { contentType: 'application/json', cacheControl: 'no-store' }

async function readMarker(
  store: SyncStore,
  slug: string
): Promise<SlugMarker | null> {
  const found = await store.states.get(slugKeys.slug(slug))
  if (!found) return null
  return JSON.parse(new TextDecoder().decode(found.bytes)) as SlugMarker
}

/** The church a slug leads to, or null when nobody has it. */
export async function slugOwner(
  store: SyncStore,
  slug: string
): Promise<string | null> {
  return (await readMarker(store, slug))?.churchId ?? null
}

/** The church a slug leads to publicly: null for an unlisted one too. */
export async function listedSlugOwner(
  store: SyncStore,
  slug: string
): Promise<string | null> {
  const marker = await readMarker(store, slug)
  return marker && !marker.unlisted ? marker.churchId : null
}

/**
 * Takes `slug` for the church unless another has it: the marker is written
 * only when none exists (If-None-Match), so two owners racing for one slug
 * never both get it. `unlisted`: a slug from the PC's name; one of the
 * church's own unlisted slugs claimed listed (named after it) becomes
 * listed.
 */
export async function claimSlug(
  store: SyncStore,
  slug: string,
  churchId: string,
  { unlisted = false }: { unlisted?: boolean } = {}
): Promise<SlugClaim> {
  const marker: SlugMarker = unlisted ? { churchId, unlisted } : { churchId }
  const written = await store.states.put(slugKeys.slug(slug), encode(marker), {
    ...MARKER_OPTIONS,
    ifNoneMatch: '*',
  })
  if (written) return 'claimed'
  const current = await readMarker(store, slug)
  if (current?.churchId !== churchId) return 'taken'
  if (current.unlisted && !unlisted) {
    await store.states.put(slugKeys.slug(slug), encode(marker), MARKER_OPTIONS)
  }
  return 'own'
}

/** Frees a slug the church no longer uses. */
export async function releaseSlug(store: SyncStore, slug: string): Promise<void> {
  await store.states.delete(slugKeys.slug(slug))
}
