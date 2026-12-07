import type { SyncStore } from '../sync/state/ChurchState'
import { SyncError } from '../sync/SyncError'
import { isSlug } from './checkSlug'
import type { ChurchProfile } from './ChurchProfile'
import { slugOwner } from './claimSlug'
import { slugKeys } from './slugKeys'

/**
 * What a church's public page may show, kept apart from its encrypted
 * state so a page view reads two small objects and decrypts nothing.
 * Never the church's read path, tokens, users or owner.
 */
export interface PublicChurch {
  churchId: string
  name: string
  city: string
  country: string
  slug: string
  updatedAt: number
}

/** Rewrites the church's public page from its profile. */
export async function writePublicChurch(
  store: SyncStore,
  churchId: string,
  profile: ChurchProfile
): Promise<PublicChurch> {
  const page: PublicChurch = {
    churchId,
    name: profile.name,
    city: profile.city,
    country: profile.country,
    slug: profile.slug,
    updatedAt: profile.updatedAt,
  }
  await store.states.put(
    slugKeys.publicChurch(churchId),
    new TextEncoder().encode(JSON.stringify(page)),
    { contentType: 'application/json', cacheControl: 'no-store' }
  )
  return page
}

/**
 * The public page a slug leads to; an old slug of the church leads to it
 * too (its `slug` is then the current one). 404 for anything else.
 */
export async function readPublicChurch(
  store: SyncStore,
  slug: string
): Promise<PublicChurch> {
  const notFound = new SyncError(404, 'not_found', 'No church has this address')
  const churchId = isSlug(slug) ? await slugOwner(store, slug) : null
  if (!churchId) throw notFound
  const found = await store.states.get(slugKeys.publicChurch(churchId))
  if (!found) throw notFound
  return JSON.parse(new TextDecoder().decode(found.bytes)) as PublicChurch
}
