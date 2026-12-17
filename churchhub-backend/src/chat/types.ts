/** One message as the log keeps it: the device's ciphertext and what the backend vouches for. */
export interface StoredChatMessage {
  /** +1 per message, per church: the order every device shows. */
  seq: number
  /** The sending device's own id for it: a resend with the same one isn't stored twice. */
  messageId: string
  deviceId: string
  /** The sending device's user, as the backend checked its token; null: the church PC. */
  userId: string | null
  /** Which chat key generation sealed it. */
  keyId: string
  /** base64url: the backend never reads it. */
  ciphertext: string
  /** Epoch ms the backend stored it. */
  at: number
}

/** What dedupes a resend of a message of the page before. */
export interface ChatMessageRef {
  deviceId: string
  messageId: string
  seq: number
  at: number
}

/**
 * One object of the log, `chat/<churchId>/<firstSeq>.bin`: messages in
 * seq order. Only the newest page takes new messages, while it is open.
 */
export interface ChatPage {
  messages: StoredChatMessage[]
  /** The highest seq this page gave (its first seq - 1 while it gave none). */
  lastSeq: number
  /** The page before's messages, so their resends are found too. */
  carried: ChatMessageRef[]
  /** A clear started a new page after it: it takes no more messages. */
  closed: boolean
}

/** The log's page keys (oldest first) and its newest page with its ETag. */
export interface ChatTail {
  keys: string[]
  page: ChatPage | null
  etag: string | null
}

/** A message as the routes answer it. */
export type ChatMessage = Omit<StoredChatMessage, 'deviceId'>

/** A list call's answer. */
export interface ChatMessageList {
  messages: ChatMessage[]
  /** The `after` of the next call. */
  cursor: number
  /** Every message before it is gone (cleared, or past the 90 days). */
  oldestSeq: number
  /** More messages follow the ones answered: call again at once. */
  more: boolean
}
