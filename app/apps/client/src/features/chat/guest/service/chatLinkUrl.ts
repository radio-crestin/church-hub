/** The guest page, as screen links have `/screen/<id>`. */
export const GUEST_CHAT_PATH = '/chat/guest'

/** How a guest link reaches the church computer. */
export type GuestChatLink =
  /** Over the internet: the web app, through the relay and WebRTC. */
  | { kind: 'tunnel'; relay: string; room: string; token: string }
  /** On the church network: the computer's own page. */
  | { kind: 'direct'; token: string }

/**
 * The link a guest opens over the internet: the web app's guest page, with
 * where to reach the computer and the token in the fragment, never sent to
 * a server (`<web app>/chat/guest#r=<relay>&h=<room>&g=<token>`).
 */
export function buildGuestChatUrl(
  publicAppUrl: string,
  { relay, room, token }: { relay: string; room: string; token: string },
) {
  const fragment = new URLSearchParams({ r: relay, h: room, g: token })
  return `${publicAppUrl.replace(/\/+$/, '')}${GUEST_CHAT_PATH}#${fragment}`
}

/** The link on the church network: `http://<address>:<port>/chat/guest#g=<token>`. */
export function buildDirectGuestChatUrl(base: string, token: string) {
  return `${base}${GUEST_CHAT_PATH}#${new URLSearchParams({ g: token })}`
}

/** The guest link this page was opened with, or null. */
export function parseGuestChatUrl(
  url: URL,
  base = import.meta.env.BASE_URL,
): GuestChatLink | null {
  const path = url.pathname.replace(/\/+$/, '')
  if (path !== `${base.replace(/\/+$/, '')}${GUEST_CHAT_PATH}`) return null
  const fragment = new URLSearchParams(url.hash.slice(1))
  const token = fragment.get('g')
  if (!token) return null
  const relay = fragment.get('r')
  const room = fragment.get('h')
  if (relay && room) return { kind: 'tunnel', relay, room, token }
  return { kind: 'direct', token }
}
