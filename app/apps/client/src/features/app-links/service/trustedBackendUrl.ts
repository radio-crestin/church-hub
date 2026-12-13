import {
  CURRENT_BACKEND_URL,
  HUB_BACKEND_URL,
} from '~/features/public-app/service/currentBackendUrl'
import { DEFAULT_SYNC_SERVICE_URL } from '~/features/public-app/service/defaultSyncServiceUrl'

const trimmed = (url: string) => url.replace(/\/+$/, '')

/** Church Hub's own backends: the hub's, this build's, the legacy one older links mean. */
const CHURCH_HUB_BACKENDS = new Set(
  [HUB_BACKEND_URL, CURRENT_BACKEND_URL, DEFAULT_SYNC_SERVICE_URL].map(trimmed),
)

/**
 * A backend a link names (a shared screen's relay, a song's sync service)
 * when it is one of Church Hub's own, over https; null for any other. The
 * phone app reads it with its own HTTP client, which no CORS or
 * private-network rule holds back: a link must never lead it to another
 * host, least of all one on the phone's network or the phone itself.
 */
export function trustedBackendUrl(url: string | null | undefined) {
  const base = url ? trimmed(url) : ''
  return base.startsWith('https://') && CHURCH_HUB_BACKENDS.has(base)
    ? base
    : null
}
