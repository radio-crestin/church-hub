/** One message of a chat room. */
export interface ChatMessage {
  id: number
  roomId: number
  /** The sender's user id; null: this computer's own app, or a guest. */
  senderId: number | null
  /** The sender's name when sent; '' for this computer's own app. */
  senderName: string
  /** Sent by someone without an account, through the room's secret link. */
  guest: boolean
  /** A proposal's card: the proposal's title, as it was proposed. */
  text: string
  /** Unix time, ms. */
  createdAt: number
  /** Set: the message is this proposal's card (see upsertProposalCard). */
  proposalId: string | null
}

/** A room's messages after an id, and what is left of the room before them. */
export interface ChatMessagePage {
  data: ChatMessage[]
  /**
   * The room's oldest message kept (null: none): a page drops what it holds
   * from before it, gone with a clear or the 30 days.
   */
  oldestId: number | null
}

/** A chat room: every user who may chat sees all of them. */
export interface ChatRoom {
  id: number
  name: string
  /** Unix time, ms. */
  createdAt: number
  /** The room's newest message (its text cut short); null when it has none. */
  last: {
    id: number
    senderId: number | null
    senderName: string
    guest: boolean
    text: string
    createdAt: number
    proposalId: string | null
    /** The reader's own, sent from the device that asks: nothing to tell of. */
    own: boolean
  } | null
  /** Messages the reader hasn't read yet, but this device's own (see listChatRooms). */
  unread: number
}

/** A secret link to one room, for someone without an account. */
export interface ChatLink {
  id: string
  roomId: number
  /** Unix time, ms. */
  createdAt: number
  /** Unix time, ms: past it the link is refused. */
  expiresAt: number
}

/** How long a message is kept. */
export const CHAT_RETENTION_MS = 30 * 24 * 60 * 60 * 1000

/** The longest message, in characters. */
export const CHAT_MESSAGE_MAX_LENGTH = 500

/** The longest room name, and guest name, in characters. */
export const CHAT_NAME_MAX_LENGTH = 40

/** The most messages one list answer holds (the newest ones). */
export const CHAT_LIST_LIMIT = 200

/** A guest link stands 30 days, unless revoked before. */
export const CHAT_LINK_TTL_MS = 30 * 24 * 60 * 60 * 1000

/** Marks a guest link's token, so other tokens skip the lookup. */
export const CHAT_LINK_PREFIX = 'cht_'
