import { setAppBasepath } from '~/utils/appBasepath'
import { churchBase } from './appHome'
import type { ChurchBinding } from './churchBinding'
import { churchSlugOfPath } from './churchPage'

const BASE = import.meta.env.BASE_URL

/**
 * Puts the app's routes under the church's address (`/<slug>/…`), moving
 * an address of before (`/songs/12`, or an old slug's) there, so links and
 * bookmarks keep working. A church not named yet, or a guest, stays at the
 * build's base.
 */
export function placeApp(binding: ChurchBinding | null) {
  const base = churchBase(binding)
  const { pathname, search, hash } = window.location
  if (!`${pathname}/`.startsWith(base)) {
    const slug = churchSlugOfPath(pathname)
    const route = pathname.slice(BASE.length + (slug?.length ?? 0))
    const path = `${base}${route.replace(/^\//, '')}`
    window.history.replaceState(null, '', `${path}${search}${hash}`)
  }
  setAppBasepath(base)
}
