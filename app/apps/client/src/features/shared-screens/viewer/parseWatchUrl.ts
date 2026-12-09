import { HUB_BACKEND_URL } from '~/features/public-app/service/currentBackendUrl'

/** Where a shared screen's viewer finds it (server sharedScreenUrl). */
export interface WatchTarget {
  /** The screen's channel on the relay: what the link opens, nothing more. */
  channel: string
  /** The relay (churchhub-backend). */
  relay: string
  /**
   * The church PC's room, for watching it directly, in a link made before
   * short ones (`p`); null otherwise: the first snapshot names it.
   */
  room: string | null
}

/** A short link's channel (v2, 128 bits), or a link's made before them (v1). */
const CHANNEL = /^(?:v1[A-Za-z0-9_-]{43}|v2[A-Za-z0-9_-]{22})$/
/** `/watch`, or under a church's address: `/<slug>/watch`. */
const WATCH_PATH = /^\/(?:[a-z0-9]+(?:-[a-z0-9]+)+\/)?watch\/?$/

/**
 * The shared screen this page was opened for (`/<slug>/watch#c=…`, with
 * `&r=<relay>` off the hub's relay; `/watch#c=…&r=…&p=…` made before), or
 * null for any other page; `'invalid'` for a watch link cut short.
 */
export function parseWatchUrl(url: URL): WatchTarget | 'invalid' | null {
  if (!WATCH_PATH.test(url.pathname)) return null
  const fragment = new URLSearchParams(url.hash.slice(1))
  const channel = fragment.get('c') ?? ''
  const relay = fragment.get('r') ?? HUB_BACKEND_URL
  if (!CHANNEL.test(channel) || !/^https?:\/\//.test(relay)) return 'invalid'
  return {
    channel,
    relay: relay.replace(/\/+$/, ''),
    room: fragment.get('p'),
  }
}
