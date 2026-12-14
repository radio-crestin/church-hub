/** One message of the church's chat between the worship team and the control room. */
export interface ChatMessage {
  id: number
  /** The sender's user id; null: this computer's own app (no user). */
  senderId: number | null
  /** The sender's name when sent; '' for this computer's own app. */
  senderName: string
  text: string
  /** Unix time, ms. */
  createdAt: number
}

/** How long a message is kept. */
export const CHAT_RETENTION_MS = 30 * 24 * 60 * 60 * 1000

/** The longest message, in characters. */
export const CHAT_MESSAGE_MAX_LENGTH = 500

/** The most messages one list answer holds (the newest ones). */
export const CHAT_LIST_LIMIT = 200
