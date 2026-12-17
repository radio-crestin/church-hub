import { getWsUrl } from '~/config'
import { getStoredUserToken } from './userToken'

/**
 * The server's `/ws`, signed in with the stored token when there is one
 * (`?token=`: a WebSocket carries no headers), or null while no server is
 * set (a phone not joined yet). The server checks each command against who
 * opened the socket.
 */
export function buildWsUrl(): string | null {
  const base = getWsUrl()
  if (!base) return null
  const token = getStoredUserToken()
  return token ? `${base}/ws?token=${encodeURIComponent(token)}` : `${base}/ws`
}
