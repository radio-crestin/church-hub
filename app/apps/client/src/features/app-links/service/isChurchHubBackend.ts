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

/** Whether `url` is one of Church Hub's own backends (this build's may be http, in development). */
export const isChurchHubBackend = (url: string | null | undefined): boolean =>
  !!url && CHURCH_HUB_BACKENDS.has(trimmed(url))
