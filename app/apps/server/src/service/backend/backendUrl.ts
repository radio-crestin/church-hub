import { getBackendBaseUrl } from './getBackendBaseUrl'

/**
 * A backend route's address under `base` (default: this version's backend),
 * keeping the base's path prefix: `https://hub.radiocrestin.ro/api` +
 * `/auth/youtube` is `…/api/auth/youtube`, where `new URL('/auth/youtube',
 * base)` would drop the `/api`.
 */
export function backendUrl(path: string, base = getBackendBaseUrl()): URL {
  return new URL(`${base.replace(/\/+$/, '')}${path}`)
}
