import { libraryKeys } from '../library/libraryKeys'
import type { SyncStore } from '../sync/state/ChurchState'
import { SyncError } from '../sync/SyncError'
import { isSlug } from './checkSlug'
import type { ChurchProfile } from './ChurchProfile'
import { listedSlugOwner } from './claimSlug'
import {
  NO_PUBLIC_CONTENT,
  type PublicContent,
  type PublicSource,
} from './PublicContent'
import { slugKeys } from './slugKeys'

/**
 * What a church's public page may show, kept apart from its encrypted
 * state so a page view reads two small objects and decrypts nothing:
 * the profile, and the content the church chose to publish.
 * Never the church's id, read path, tokens, users or owner.
 */
export interface PublicChurch extends PublicContent {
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

/** A public page as answered: each source with where to read it. */
export interface PublicChurchPage extends Omit<PublicChurch, 'sources'> {
  sources: Array<PublicSource & { manifestUrl: string }>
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

/** The church's public page as stored, or null before it is named. */
export async function readStoredPublicChurch(
  store: SyncStore,
  churchId: string
): Promise<PublicChurch | null> {
  const found = await store.states.get(slugKeys.publicChurch(churchId))
  if (!found) return null
  const page = JSON.parse(new TextDecoder().decode(found.bytes)) as PublicChurch
  return { ...NO_PUBLIC_CONTENT, ...page }
}

async function writePage(
  store: SyncStore,
  churchId: string,
  page: PublicChurch
): Promise<PublicChurch> {
  await store.states.put(
    slugKeys.publicChurch(churchId),
    new TextEncoder().encode(JSON.stringify(page)),
    { contentType: 'application/json', cacheControl: 'no-store' }
  )
  return page
}

/** Rewrites the church's public page from its profile, keeping its content. */
export async function writePublicChurch(
  store: SyncStore,
  churchId: string,
  profile: ChurchProfile
): Promise<PublicChurch> {
  const current = await readStoredPublicChurch(store, churchId)
  return writePage(store, churchId, {
    churchMatch: await churchMatch(churchId),
    name: profile.name,
    city: profile.city,
    country: profile.country,
    slug: profile.slug,
    sources: current?.sources ?? [],
    programs: current?.programs ?? [],
    updatedAt: profile.updatedAt,
  })
}

/**
 * Replaces what the church's page shows (409 not_named before the owner
 * named the church: a page has no address yet).
 */
export async function writePublicContent(
  store: SyncStore,
  churchId: string,
  content: PublicContent
): Promise<PublicChurch> {
  const current = await readStoredPublicChurch(store, churchId)
  if (!current) {
    throw new SyncError(
      409,
      'not_named',
      'Name the church first: its page has no address yet'
    )
  }
  return writePage(store, churchId, {
    ...current,
    ...content,
    updatedAt: Date.now(),
  })
}

/**
 * The public page a slug leads to; an old slug of the church leads to it
 * too (its `slug` is then the current one). 404 for anything else, a slug
 * from the church's PC name included (unlisted: it leads only the church's
 * own devices to it).
 */
export async function readPublicChurch(
  store: SyncStore,
  slug: string
): Promise<PublicChurchPage> {
  const notFound = new SyncError(404, 'not_found', 'No church has this address')
  const churchId = isSlug(slug) ? await listedSlugOwner(store, slug) : null
  const page = churchId ? await readStoredPublicChurch(store, churchId) : null
  if (!page) throw notFound
  return {
    ...page,
    sources: page.sources.map((source) => ({
      ...source,
      manifestUrl: store.bucket.publicUrl(
        libraryKeys.manifest(source.sourceId)
      ),
    })),
  }
}
