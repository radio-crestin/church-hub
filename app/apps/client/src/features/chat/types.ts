/** One message between the worship team and the control room (server: service/chat). */
export interface ChatMessage {
  id: number
  /** The sender's user id; null: the church computer's own app. */
  senderId: number | null
  /** The sender's name when sent; '' for the church computer's own app. */
  senderName: string
  text: string
  /** Unix time, ms. */
  createdAt: number
}
