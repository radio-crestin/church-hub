import {
  bindingOfSlug,
  churchRemovedAt,
  churchRemovedNoted,
  getChurchBinding,
  noteChurchRemoved,
  saveChurchBinding,
} from './churchBinding'
import {
  type ChurchPageResult,
  churchSlugOfPath,
  fetchChurchLibrary,
  fetchPublicChurch,
} from './churchPage'
import { keptBindingOf } from './keptBindingOf'
import { requestChurch } from './pageChurch'

const BASE = import.meta.env.BASE_URL
/** A set of songs under the church's page: `/s/<sourceId>`. */
const LIBRARY_PATH = /^\/s\/([A-Za-z0-9_-]{1,128})\/?$/

const moveTo = (path: string) =>
  window.history.replaceState(null, '', `${path}${window.location.search}`)

/**
 * What an address under a church's (`/<slug>…`) opens:
 * - `/<slug>`: its page, for everyone (with "Open app" on its devices);
 * - `/<slug>/s/<sourceId>`: one of its shared sets of songs;
 * - any other `/<slug>/…`: the app, on a browser that keeps the church
 *   (null: the app starts on that church, made active once this page holds
 *   the server); for anyone else, its page.
 * An old address moves to the current one. Null too when the address is
 * no church's; on a browser with a church of its own, an address that
 * leads nowhere (or offline) starts the app as well. A church that just
 * removed this device: the app starts, to say so, whatever its address;
 * later, at that church's app addresses too.
 */
export async function openChurchPage(): Promise<ChurchPageResult | null> {
  const slug = churchSlugOfPath()
  if (!slug || churchRemovedNoted()) return null
  const rest = window.location.pathname.slice(BASE.length + slug.length)
  const sourceId = rest.match(LIBRARY_PATH)?.[1]
  const appPath = rest !== '' && rest !== '/' && !sourceId
  const kept = bindingOfSlug(slug)
  if (appPath && kept) {
    requestChurch(kept.churchId)
    return null
  }
  if (appPath && churchRemovedAt(slug)) {
    noteChurchRemoved()
    return null
  }
  const result = await fetchPublicChurch(slug)
  if (result.kind !== 'found') return getChurchBinding() ? null : result
  const current = result.church.slug
  if (appPath) {
    const own = await keptBindingOf(result.church)
    if (own) {
      // This browser's church, under an address it had before.
      saveChurchBinding({ ...own, slug: current })
      requestChurch(own.churchId)
      moveTo(`${BASE}${current}${rest}`)
      return null
    }
    moveTo(`${BASE}${current}`)
    return result
  }
  if (current !== slug) moveTo(`${BASE}${current}${rest}`)
  if (!sourceId) return result
  return { ...result, library: await fetchChurchLibrary(current, sourceId) }
}
