import { getChurchBinding } from './churchBinding'
import {
  type ChurchPageResult,
  churchSlugOfPath,
  fetchChurchLibrary,
  fetchPublicChurch,
} from './churchPage'

const BASE = import.meta.env.BASE_URL
/** A set of songs under the church's page: `/s/<sourceId>`. */
const LIBRARY_PATH = /^\/s\/([A-Za-z0-9_-]{1,128})\/?$/

/**
 * A church's page when the address is `/<slug>` (or one of its shared
 * sets of songs, `/<slug>/s/<sourceId>`): the church it leads to
 * (an old slug's address is moved to the current one), or why it can't
 * be shown. Null when the address is no church's: the app starts. On a
 * device with a church of its own, an address that is no church's (one
 * of the app's own pages, or offline) starts the app too.
 */
export async function openChurchPage(): Promise<ChurchPageResult | null> {
  const slug = churchSlugOfPath()
  if (!slug) return null
  const result = await fetchPublicChurch(slug)
  if (result.kind !== 'found') return getChurchBinding() ? null : result
  const rest = window.location.pathname.slice(BASE.length + slug.length)
  if (result.church.slug !== slug) {
    window.history.replaceState(
      null,
      '',
      `${BASE}${result.church.slug}${rest}${window.location.search}`,
    )
  }
  const sourceId = rest.match(LIBRARY_PATH)?.[1]
  if (!sourceId) return result
  return {
    ...result,
    library: await fetchChurchLibrary(result.church.slug, sourceId),
  }
}
