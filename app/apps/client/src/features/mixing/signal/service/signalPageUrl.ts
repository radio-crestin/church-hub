import { getApiUrl } from '~/config'

/** The page's own API on the computer it came from (`/api/mixing/signal/<id>…`). */
export function signalPageUrl(id: string, part = ''): string {
  return `${getApiUrl() ?? window.location.origin}/api/mixing/signal/${id}${part}`
}
