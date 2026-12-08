/** A link another device shows a screen through (T-214). */
export interface ScreenLink {
  id: string
  /** The screen it shows. */
  screenId: number
  /** SHA-256 of its token (base64url): the token itself is never kept. */
  tokenHash: string
  /** Epoch ms. */
  createdAt: number
  /** Epoch ms: past it the link is refused. */
  expiresAt: number
}

/** A link as listed: no hash. */
export type ScreenLinkInfo = Omit<ScreenLink, 'tokenHash'>

/** Where a link's device reaches its screen: a relay, and the rooms to try. */
export interface ScreenLinkReach {
  relay: string
  /** The room of the server that made the link (this PC's, or the phone's). */
  room: string
  /** The church PC's room, tried first; null when the PC made the link. */
  pcRoom: string | null
}

/** Where a short link resolves: the church's address and its sync service. */
export interface ScreenLinkAddress {
  slug: string
  serviceUrl: string
}
