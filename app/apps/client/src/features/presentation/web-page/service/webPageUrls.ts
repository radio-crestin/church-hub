import { getApiUrl, getWsUrl } from '~/config'
import { getStoredUserToken } from '~/service/api-url'

const socketBase = () => getWsUrl() ?? getApiUrl()?.replace(/^http/, 'ws')

/**
 * No header goes with a socket or an <img>, and some devices keep no cookie:
 * the sign-in goes in the address (the server's socketSignIn.ts).
 */
function signedIn(url: string, query: Record<string, string> = {}): string {
  const token = getStoredUserToken()
  const params = new URLSearchParams({ ...query, ...(token && { token }) })
  return params.size > 0 ? `${url}?${params}` : url
}

/** A page's live picture as H.264 over a websocket (null: no server). */
export function webPageStreamSocketUrl(
  pageId: string,
  query: { session: string; attempt: string },
): string | null {
  const base = socketBase()
  return base ? signedIn(`${base}/api/web-pages/${pageId}/stream`, query) : null
}

/** A page's live picture as MJPEG, for an <img>. */
export const webPageMjpegUrl = (pageId: string, session: string) =>
  signedIn(`${getApiUrl()}/api/web-pages/${pageId}/stream.mjpg`, { session })

/** Where what someone does on the preview goes (null: no server). */
export function webPageInputUrl(pageId: string): string | null {
  const base = socketBase()
  return base ? signedIn(`${base}/api/web-pages/${pageId}/input`) : null
}
