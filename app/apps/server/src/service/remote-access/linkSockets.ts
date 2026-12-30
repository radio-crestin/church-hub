import type { LinkShare } from './tunnelSession'

/**
 * A live page over the encrypted link has two sockets in a row: this
 * server's, on loopback, which is always empty, and the link's, where what a
 * slow or gone device hasn't taken waits. The tunnel names the first with a
 * key only it knows, so whoever sends to it can ask how much waits on the
 * second.
 */
export const LINK_SOCKET_HEADER = 'x-link-socket'

const shares = new Map<string, LinkShare>()

/** A key for a new socket of the tunnel, good until `forget`. */
export function announceLinkSocket(share: LinkShare) {
  const key = crypto.randomUUID()
  shares.set(key, share)
  return { key, forget: () => void shares.delete(key) }
}

/** The link behind the socket this request opens; undefined when it didn't come over one. */
export const linkBehind = (req: Request): LinkShare | undefined =>
  shares.get(req.headers.get(LINK_SOCKET_HEADER) ?? '')
