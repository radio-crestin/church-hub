import { APP_ROUTE_SEGMENTS } from '~/features/public-app/service/appRouteSegments'
import { safeAppPath } from '~/features/public-app/service/churchAddress'
import { churchSlugOfPath } from '~/features/public-app/service/churchPage'
import { CURRENT_BACKEND_URL } from '~/features/public-app/service/currentBackendUrl'
import { DEFAULT_SYNC_SERVICE_URL } from '~/features/public-app/service/defaultSyncServiceUrl'
import { sharedSongLink } from '~/features/public-app/service/sharedSong'
import { parseScreenLinkUrl } from '~/features/screen-links/service/screenLinkUrl'
import { parseWatchUrl } from '~/features/shared-screens/viewer/parseWatchUrl'
import { hubUrlOf } from './hubUrlOf'
import { trustedBackendUrl } from './trustedBackendUrl'

/** The web app's own pages: never one of the app's, under a church's address or not. */
const WEB_APP_PAGES = new Set(['join', 'login', 's', 'song', 'watch'])

/**
 * A song's link as the app's page of it, naming the sync service it
 * reads from: the link's own (`?s=`) when it is Church Hub's, else the
 * hub's under a church's address, else the legacy one older links meant
 * (openSharedSong).
 */
function sharedSongAddress({ pathname, searchParams }: URL): string | null {
  const link = sharedSongLink(pathname)
  if (!link) return null
  const service =
    trustedBackendUrl(searchParams.get('s')) ??
    (link.slug ? CURRENT_BACKEND_URL : DEFAULT_SYNC_SERVICE_URL)
  return `/song/${link.linkId}?${new URLSearchParams({ s: service })}`
}

/**
 * A page of the app, under a church's address (`/<slug>/songs/12`) or
 * not (`/songs/12`); the church's address alone is the app's home.
 */
function appPageAddress({ pathname, search }: URL): string | null {
  const slug = churchSlugOfPath(pathname)
  const route = slug ? pathname.slice(slug.length + 1) || '/' : pathname
  if (route === '/') return slug ? '/' : null
  const first = route.split('/')[1] ?? ''
  if (!APP_ROUTE_SEGMENTS.has(first) || WEB_APP_PAGES.has(first)) return null
  return safeAppPath(route, search)
}

/**
 * The app's address of a hub link (`https://hub.radiocrestin.ro/…`, or
 * the web app banner's `churchhub://hub.radiocrestin.ro/…`), the
 * page the web app opens for it: a page of the app (`/<slug>/songs/12` →
 * `/songs/12`), a shared song (`/song/<id>?s=<service>`), a shared screen
 * (`/watch#c=…`), or a screen link's screen (`/screen/<id>`, shown with
 * the phone's own account, not the link's token). Null for anything else:
 * another site, the landing page, the API, a church's public pages.
 */
export function appAddressOfHubLink(link: string): string | null {
  const url = hubUrlOf(link)
  if (!url) return null
  if (parseWatchUrl(url)) return `/watch${url.hash}`
  const song = sharedSongAddress(url)
  if (song) return song
  const screen = parseScreenLinkUrl(url)
  if (screen) return `/screen/${screen.screenId}`
  return appPageAddress(url)
}
