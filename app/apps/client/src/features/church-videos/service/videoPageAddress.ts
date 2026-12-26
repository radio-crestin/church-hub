import { CURRENT_BACKEND_URL } from '~/features/public-app/service/currentBackendUrl'

/** A page of the hub that shows a church's videos. */
export type VideoPageAddress =
  /** One video: its page, or its player alone in another website. */
  | { kind: 'watch' | 'embed'; id: string; service: string }
  /** All of them, for whoever has the secret link; its token is empty in a link cut short. */
  | { kind: 'secret'; token: string; service: string }

const ONE_VIDEO = /^\/(live|embed)\/([^/]+)\/?$/
const ALL_VIDEOS = /^\/videos\/?$/

/** Whether this page is a video's player inside another website. */
export const isEmbedPage = (pathname = window.location.pathname) =>
  pathname.startsWith('/embed/')

/** The service a link names (`?s=`), else the hub's own. */
function serviceOf(url: URL): string {
  const named = url.searchParams.get('s') ?? ''
  return /^https?:\/\//.test(named)
    ? named.replace(/\/+$/, '')
    : CURRENT_BACKEND_URL
}

/**
 * The video page an address opens (server church-videos/videoUrls.ts), null
 * for any other: `/live/<id>`, `/embed/<id>`, or `/videos#t=<token>`, the
 * token after the `#` so that no server ever reads it.
 */
export function videoPageAddress(url: URL): VideoPageAddress | null {
  const service = serviceOf(url)
  const [, page, id] = url.pathname.match(ONE_VIDEO) ?? []
  if (id) return { kind: page === 'live' ? 'watch' : 'embed', id, service }
  if (!ALL_VIDEOS.test(url.pathname)) return null
  const token = new URLSearchParams(url.hash.slice(1)).get('t') ?? ''
  return { kind: 'secret', token, service }
}
