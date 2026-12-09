import { DEFAULT_BACKEND_URL } from '../../backend/defaultBackendUrl'

/**
 * A short link's `s`: the sync service it resolves through, left out when
 * it is the hub's (the public app's own: currentBackendUrl.ts).
 */
export function serviceParam(serviceUrl: string): { s?: string } {
  const url = serviceUrl.replace(/\/+$/, '')
  return url === DEFAULT_BACKEND_URL ? {} : { s: url }
}
