import { getChurchBinding } from './churchBinding'
import {
  type ChurchPageResult,
  churchSlugOfPath,
  fetchPublicChurch,
} from './churchPage'

const BASE = import.meta.env.BASE_URL

/**
 * A church's page when the address is `/<slug>`: the church it leads to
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
  if (result.church.slug !== slug) {
    const rest = window.location.pathname.slice(BASE.length + slug.length)
    window.history.replaceState(
      null,
      '',
      `${BASE}${result.church.slug}${rest}${window.location.search}`,
    )
  }
  return result
}
