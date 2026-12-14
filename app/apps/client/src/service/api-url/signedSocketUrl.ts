import { getStoredUserToken } from './userToken'

/**
 * The server's `/ws` at `base` (ws:// or wss://), signed in with the stored
 * token when there is one: a WebSocket carries no headers, and the server
 * checks each command against who sent it.
 */
export function signedSocketUrl(base: string): string {
  const token = getStoredUserToken()
  return token ? `${base}/ws?token=${encodeURIComponent(token)}` : `${base}/ws`
}

/** A socket URL fit to show or log: its token hidden. */
export function withoutToken(url: string): string {
  return url.replace(/([?&]token=)[^&]+/, '$1…')
}
