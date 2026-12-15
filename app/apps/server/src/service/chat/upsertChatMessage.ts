import type { ChatMessage } from './types'
import { getRawDatabase } from '../../db'

export type ChatMessageInput = Omit<ChatMessage, 'id' | 'createdAt'>

/** Adds a message to its room, dated now. */
export function upsertChatMessage(input: ChatMessageInput): ChatMessage {
  const createdAt = Date.now()
  const { lastInsertRowid } = getRawDatabase()
    .query(
      `INSERT INTO chat_messages
         (room_id, sender_id, sender_name, guest, text, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .run(
      input.roomId,
      input.senderId,
      input.senderName,
      input.guest ? 1 : 0,
      input.text,
      createdAt,
    )
  return { id: Number(lastInsertRowid), ...input, createdAt }
}
