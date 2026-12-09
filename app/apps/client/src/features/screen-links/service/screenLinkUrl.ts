import {
  CURRENT_BACKEND_URL,
  HUB_BACKEND_URL,
} from '~/features/public-app/service/currentBackendUrl'
import { isServiceUrl } from '~/features/public-app/utils/isServiceUrl'

/** Where a screen link's device finds the screen (T-214). */
export interface ScreenLinkTarget {
  /** The signaling relay. */
  relay: string
  /** The phone's room: it hosts the screen while the PC is off. */
  room: string
  /** The church PC's room, preferred when it answers. */
  pcRoom: string | null
  /** The link's token: what the device signs in with. */
  token: string
  screenId: number
}

/**
 * A short screen link: the church's address and the token alone; the sync
 * service names the relay and rooms (resolveScreenLink).
 */
export interface ShortScreenLink {
  slug: string
  screenId: number
  token: string
  /** The sync service it resolves through. */
  serviceUrl: string
}

/**
 * The long link another device opens: the web app's screen page, with
 * where to reach it in the fragment (never sent to a server). For a church
 * whose sync service doesn't keep links (an older one, or none).
 */
export function buildScreenLinkUrl(origin: string, target: ScreenLinkTarget) {
  const fragment = new URLSearchParams({
    r: target.relay,
    h: target.room,
    g: target.token,
  })
  if (target.pcRoom) fragment.set('p', target.pcRoom)
  return `${origin}/screen/${target.screenId}#${fragment}`
}

/**
 * The short link another device opens: the screen page under the church's
 * address, the token in the fragment (never sent to a server), and the
 * sync service only when it isn't the hub's
 * (`<origin>/<slug>/screen/<id>#g=<token>[&s=<service>]`).
 */
export function buildShortScreenLinkUrl(origin: string, link: ShortScreenLink) {
  const fragment = new URLSearchParams({ g: link.token })
  const service = link.serviceUrl.replace(/\/+$/, '')
  if (service !== HUB_BACKEND_URL) fragment.set('s', service)
  return `${origin}/${link.slug}/screen/${link.screenId}#${fragment}`
}

const LONG_PATH = /^\/screen\/(\d+)\/?$/
const SHORT_PATH = /^\/([a-z0-9]+(?:-[a-z0-9]+)+)\/screen\/(\d+)\/?$/

/** A short link's parts, or null when the page isn't one. */
function parseShortLink(
  url: URL,
  fragment: URLSearchParams,
): ShortScreenLink | null {
  const path = url.pathname.match(SHORT_PATH)
  const token = fragment.get('g')
  const serviceUrl = fragment.get('s') ?? CURRENT_BACKEND_URL
  if (!path || !token || fragment.has('h') || !isServiceUrl(serviceUrl)) {
    return null
  }
  return {
    slug: path[1],
    screenId: Number(path[2]),
    token,
    serviceUrl: serviceUrl.replace(/\/+$/, ''),
  }
}

/** Whether a screen link names its church by its address. */
export const isShortScreenLink = (
  link: ScreenLinkTarget | ShortScreenLink,
): link is ShortScreenLink => 'slug' in link

/**
 * The screen link this page was opened with: a long one
 * (`/screen/<id>#r=…&h=…&g=…[&p=…]`), a short one
 * (`/<slug>/screen/<id>#g=…[&s=…]`), or null.
 */
export function parseScreenLinkUrl(
  url: URL,
): ScreenLinkTarget | ShortScreenLink | null {
  const fragment = new URLSearchParams(url.hash.slice(1))
  const short = parseShortLink(url, fragment)
  if (short) return short
  const screen = url.pathname.match(LONG_PATH)
  const relay = fragment.get('r')
  const room = fragment.get('h')
  const token = fragment.get('g')
  if (!screen || !relay || !room || !token) return null
  return {
    relay,
    room,
    token,
    pcRoom: fragment.get('p'),
    screenId: Number(screen[1]),
  }
}

/**
 * A direct link on the church network: the PC's own page by its LAN
 * address, with the token the device signs in with (signInWithScreenLink).
 */
export function buildDirectScreenLinkUrl(
  base: string,
  screenId: number,
  token: string,
) {
  return `${base}/screen/${screenId}#${new URLSearchParams({ g: token })}`
}

/** The token of a direct screen link this page was opened with, or null. */
export function parseDirectScreenLinkToken(url: URL): string | null {
  if (!LONG_PATH.test(url.pathname)) return null
  const fragment = new URLSearchParams(url.hash.slice(1))
  return fragment.has('h') ? null : fragment.get('g')
}
