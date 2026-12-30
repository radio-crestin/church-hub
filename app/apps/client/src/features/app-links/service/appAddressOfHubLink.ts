import { parseGuestChatUrl } from '~/features/chat/guest/service/chatLinkUrl'
import { PAIR_PATH } from '~/features/direct-link/service/pairingUrl'
import { APP_ROUTE_SEGMENTS } from '~/features/public-app/service/appRouteSegments'
import { safeAppPath } from '~/features/public-app/service/churchAddress'
import { churchSlugOfPath } from '~/features/public-app/service/churchPage'
import { CURRENT_BACKEND_URL } from '~/features/public-app/service/currentBackendUrl'
import { DEFAULT_SYNC_SERVICE_URL } from '~/features/public-app/service/defaultSyncServiceUrl'
import { sharedSongLink } from '~/features/public-app/service/sharedSong'
import { joinPathSlug } from '~/features/public-app/utils/joinPathSlug'
import { parseScreenLinkUrl } from '~/features/screen-links/service/screenLinkUrl'
import { parseWatchUrl } from '~/features/shared-screens/viewer/parseWatchUrl'
import { churchHubBackendUrl } from './churchHubBackendUrl'
import { hubUrlOf } from './hubUrlOf'

/**
 * Routes a hub link never opens as the app's page: the web app's own
 * pages, under a church's address or not, and the mixing test-signal page,
 * which only the church's computer serves (on the hub, `/signal/…` is the
 * backend's API).
 */
const NOT_FROM_HUB_LINKS = new Set([
  'join',
  'login',
  's',
  'song',
  'watch',
  'signal',
  'live',
  'embed',
  'videos',
])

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
    churchHubBackendUrl(searchParams.get('s')) ??
    (link.slug ? CURRENT_BACKEND_URL : DEFAULT_SYNC_SERVICE_URL)
  return `/song/${link.linkId}?${new URLSearchParams({ s: service })}`
}

/**
 * An invite (`/<slug>/join#t=…`, or a long `/join#c=…`) as the app's page
 * that connects the phone with it, the church's address kept beside the
 * token (`/join?church=<slug>#t=…`).
 */
function joinAddress({ pathname, hash }: URL): string | null {
  const slug = joinPathSlug(pathname)
  if (slug === undefined || hash.length < 2) return null
  const church = slug ? `?${new URLSearchParams({ church: slug })}` : ''
  return `/join${church}${hash}`
}

/**
 * A church computer's code (`/pair#…`) as the app's page that connects the
 * phone to it (openPairingLink), its relay one of Church Hub's own only.
 */
function pairAddress({ pathname, hash }: URL): string | null {
  if (pathname.replace(/\/+$/, '') !== PAIR_PATH) return null
  const params = new URLSearchParams(hash.slice(1))
  const relay = churchHubBackendUrl(params.get('relay'))
  if (relay) params.set('relay', relay)
  else params.delete('relay')
  return `${PAIR_PATH}#${params}`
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
  if (!APP_ROUTE_SEGMENTS.has(first) || NOT_FROM_HUB_LINKS.has(first))
    return null
  return safeAppPath(route, search)
}

/**
 * The app's address of a hub link (`https://hub.radiocrestin.ro/…`, or
 * the web app banner's `churchhub://hub.radiocrestin.ro/…`), the
 * page the web app opens for it: a page of the app (`/<slug>/songs/12` →
 * `/songs/12`), a shared song (`/song/<id>?s=<service>`), a shared screen
 * (`/watch#c=…`), a screen link's screen (`/screen/<id>`, shown with
 * the phone's own account, not the link's token), an invite (`/join#t=…`,
 * which connects the phone to its church), a church computer's code
 * (`/pair#…`). Null for anything else:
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
  // A chat room's guest link: the phone's own account has the Messages.
  if (parseGuestChatUrl(url)) return '/chat/'
  return joinAddress(url) ?? pairAddress(url) ?? appPageAddress(url)
}
