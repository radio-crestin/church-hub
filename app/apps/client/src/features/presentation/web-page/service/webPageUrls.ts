import { getApiUrl, getWsUrl } from '~/config'

const socketBase = () => getWsUrl() ?? getApiUrl()?.replace(/^http/, 'ws')

/** A page's live picture as H.264 over a websocket (null: no server). */
export function webPageStreamSocketUrl(pageId: string): string | null {
  const base = socketBase()
  return base ? `${base}/api/web-pages/${pageId}/stream` : null
}

/** A page's live picture as MJPEG, for an <img>. */
export const webPageMjpegUrl = (pageId: string) =>
  `${getApiUrl()}/api/web-pages/${pageId}/stream.mjpg`

/** Where what someone does on the preview goes (null: no server). */
export function webPageInputUrl(pageId: string): string | null {
  const base = socketBase()
  return base ? `${base}/api/web-pages/${pageId}/input` : null
}
