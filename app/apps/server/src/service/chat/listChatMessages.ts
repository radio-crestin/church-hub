import { CHAT_LIST_LIMIT, CHAT_RETENTION_MS, type ChatMessage } from './types'
import { getRawDatabase } from '../../db'

interface ChatMessageRow {
  id: number
  sender_id: number | null
  sender_name: string
  text: string
  created_at: number
}

/**
 * The messages of the last 30 days after `afterId` (all when 0), oldest
 * first: at most the newest 200.
 */
export function listChatMessages(afterId = 0, now = Date.now()): ChatMessage[] {
  const rows = getRawDatabase()
    .query<ChatMessageRow, [number, number, number]>(
      `SELECT * FROM (
         SELECT id, sender_id, sender_name, text, created_at FROM chat_messages
          WHERE id > ? AND created_at >= ? ORDER BY id DESC LIMIT ?
       ) ORDER BY id`,
    )
    .all(afterId, now - CHAT_RETENTION_MS, CHAT_LIST_LIMIT)
  return rows.map(toChatMessage)
}

export function toChatMessage(row: ChatMessageRow): ChatMessage {
  return {
    id: row.id,
    senderId: row.sender_id,
    senderName: row.sender_name,
    text: row.text,
    createdAt: row.created_at,
  }
}
