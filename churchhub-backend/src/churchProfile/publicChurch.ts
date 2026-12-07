import type { SyncStore } from '../sync/state/ChurchState'
import { SyncError } from '../sync/SyncError'
import { isSlug } from './checkSlug'
import type { ChurchProfile } from './ChurchProfile'
import { slugOwner } from './claimSlug'
import { slugKeys } from './slugKeys'

/**
 * What a church's public page may show, kept apart from its encrypted
 * state so a page view reads two small objects and decrypts nothing.
 * Never the church's id, read path, tokens, users or owner.
 */
export interface PublicChurch {
  /**
   * SHA-256 of `church-page:<churchId>`: a device joined to the church
   * recognises its page without the page naming the church.
   */
  churchMatch: string
  name: string
  city: string
  country: string
  slug: string
  updatedAt: number
}

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(text)
  )
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, '0')
  ).join('')
}

/**
 * What a church's page carries instead of its id, which a device that
 * knows the id computes too. The id is 96 random bits: the hash can't be
 * turned back into it.
 */
export function churchMatch(churchId: string): Promise<string> {
  return sha256Hex(`church-page:${churchId}`)
}

/** Rewrites the church's public page from its profile. */
export async function writePublicChurch(
  store: SyncStore,
  churchId: string,
  profile: ChurchProfile
): Promise<PublicChurch> {
  const page: PublicChurch = {
    churchMatch: await churchMatch(churchId),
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
