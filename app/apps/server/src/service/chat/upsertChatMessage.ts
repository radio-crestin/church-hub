import type { ChatMessage } from './types'
import { getRawDatabase } from '../../db'

export interface ChatMessageInput {
  senderId: number | null
  senderName: string
  text: string
}

/** Adds a message, dated now. */
export function upsertChatMessage(input: ChatMessageInput): ChatMessage {
  const createdAt = Date.now()
  const { lastInsertRowid } = getRawDatabase()
    .query(
      `INSERT INTO chat_messages (sender_id, sender_name, text, created_at)
       VALUES (?, ?, ?, ?)`,
    )
    .run(input.senderId, input.senderName, input.text, createdAt)
  return { id: Number(lastInsertRowid), ...input, createdAt }
}
