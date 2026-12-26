import { isChurchHubBackend } from './isChurchHubBackend'

/**
 * A backend a link names (a shared screen's relay, a song's sync service)
 * when it is one of Church Hub's own, over https; null for any other. The
 * phone app reads it with its own HTTP client, which no CORS or
 * private-network rule holds back: a link must never lead it to another
 * host, least of all one on the phone's network or the phone itself.
 */
export function churchHubBackendUrl(url: string | null | undefined) {
  const base = url ? url.replace(/\/+$/, '') : ''
  return base.startsWith('https://') && isChurchHubBackend(base) ? base : null
}
