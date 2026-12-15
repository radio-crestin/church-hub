import {
  CHAT_LIST_LIMIT,
  CHAT_RETENTION_MS,
  type ChatMessage,
  type ChatMessagePage,
} from './types'
import { getRawDatabase } from '../../db'

interface ChatMessageRow {
  id: number
  room_id: number
  sender_id: number | null
  sender_name: string
  guest: number
  text: string
  created_at: number
}

/**
 * A room's messages of the last 30 days after `afterId` (all when 0),
 * oldest first: at most the newest 200; and the oldest one it keeps.
 */
export function listChatMessages(
  roomId: number,
  afterId = 0,
  now = Date.now(),
): ChatMessagePage {
  const db = getRawDatabase()
  const since = now - CHAT_RETENTION_MS
  const rows = db
    .query<ChatMessageRow, [number, number, number, number]>(
      `SELECT * FROM (
         SELECT id, room_id, sender_id, sender_name, guest, text, created_at
           FROM chat_messages
          WHERE room_id = ? AND id > ? AND created_at >= ?
          ORDER BY id DESC LIMIT ?
       ) ORDER BY id`,
    )
    .all(roomId, afterId, since, CHAT_LIST_LIMIT)
  const oldest = db
    .query<{ id: number | null }, [number, number]>(
      'SELECT MIN(id) AS id FROM chat_messages WHERE room_id = ? AND created_at >= ?',
    )
    .get(roomId, since)
  return { data: rows.map(toChatMessage), oldestId: oldest?.id ?? null }
}

function toChatMessage(row: ChatMessageRow): ChatMessage {
  return {
    id: row.id,
    roomId: row.room_id,
    senderId: row.sender_id,
    senderName: row.sender_name,
    guest: row.guest === 1,
    text: row.text,
    createdAt: row.created_at,
  }
}
