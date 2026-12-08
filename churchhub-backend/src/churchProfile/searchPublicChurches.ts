import type { SyncStore } from '../sync/state/ChurchState'
import { listedSlugOwner } from './claimSlug'
import { readStoredPublicChurch } from './publicChurch'
import { dropCommonWords } from './dropCommonWords'
import { slugify } from './slugify'

const SLUGS_PREFIX = 'public-slugs/'
const SLUG_SUFFIX = '.json'
/** At most this many churches a search names. */
export const MAX_SEARCH_RESULTS = 10
/** A search shorter than this names nobody. */
export const MIN_QUERY_LENGTH = 3

/** A church a search found: only what its public page shows. */
export interface FoundChurch {
  name: string
  city: string
  country: string
  slug: string
}

/**
 * Named churches whose page address holds every word of the query (it is
 * made of the church's name and city: "biserica harul cluj" finds
 * harul-cluj-napoca, the words every church has left out of both), for
 * someone looking for their church to
 * ask to join. Only churches that have a page (a name) are found, and only
 * what the page shows anyway: name, city, country and address; never by a
 * slug from a PC's name (unlisted). The listing reads no church; only the
 * matches' pages are read.
 */
export async function searchPublicChurches(
  store: SyncStore,
  query: string
): Promise<FoundChurch[]> {
  const words = dropCommonWords(slugify(query)).split('-').filter(Boolean)
  if (words.join('').length < MIN_QUERY_LENGTH) return []
  const slugs = (await store.states.list(SLUGS_PREFIX))
    .filter((key) => key.endsWith(SLUG_SUFFIX))
    .map((key) => key.slice(SLUGS_PREFIX.length, -SLUG_SUFFIX.length))
    .filter((slug) => words.every((word) => slug.includes(word)))
    .sort()
  const churches = new Map<string, FoundChurch>()
  // An old slug leads to the church too: each church once, its page as it is now.
  for (const slug of slugs) {
    if (churches.size >= MAX_SEARCH_RESULTS) break
    const churchId = await listedSlugOwner(store, slug)
    if (!churchId || churches.has(churchId)) continue
    const page = await readStoredPublicChurch(store, churchId)
    if (page) {
      churches.set(churchId, { name: page.name, city: page.city, country: page.country, slug: page.slug })
    }
  }
  return [...churches.values()]
}
