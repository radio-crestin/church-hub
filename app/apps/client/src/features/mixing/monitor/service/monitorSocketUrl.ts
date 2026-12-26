import { getApiUrl, getWsUrl } from '~/config'
import { getStoredUserToken } from '~/service/api-url'

/**
 * A mix's listener socket: JSON `start`, then binary Opus packets. Signed in
 * with the stored token when there is one, as /ws is (buildWsUrl): over the
 * internet the browser has no cookie to send with it.
 */
export function monitorSocketUrl(mixKey: string): string | null {
  const base = getWsUrl() ?? getApiUrl()?.replace(/^http/, 'ws')
  if (!base) return null
  const query = new URLSearchParams({ mix: mixKey })
  const token = getStoredUserToken()
  if (token) query.set('token', token)
  return `${base}/api/mixing/monitor/stream?${query}`
}
