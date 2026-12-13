/**
 * How an access link reaches this PC: from anywhere, through Church Hub
 * Cloud (the web app's join link), or on the church network alone.
 */
export type AccessLinkKind = 'cloud' | 'network'

/**
 * An access link as kept, sealed on this PC only: whoever opens it is
 * signed in as its user, with their permissions, until it is deleted.
 */
export interface AccessLink {
  id: string
  kind: AccessLinkKind
  userId: number
  /** Who or what it is for ("Ana's phone"); may be empty. */
  name: string
  createdAt: number
  /** The token the link carries, kept so the link can be copied again. */
  token: string
  /** SHA-256 of the token: what a sign-in is matched by. */
  tokenHash: string
  /** A cloud link's device on the sync service. */
  deviceId?: string
}

/** An access link as listed: its address, never its bare token. */
export interface AccessLinkInfo {
  id: string
  kind: AccessLinkKind
  userId: number
  userName: string
  name: string
  createdAt: number
  url: string
  /** Epoch ms its device last reached Church Hub Cloud; null: not yet, or a network link. */
  lastSeenAt: number | null
}
