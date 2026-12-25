import { getRawDatabase } from '../../db'
import { CHAT_RETENTION_MS } from '../chat'

export interface UnsentChatMessage {
  id: number
  roomId: number
  senderId: number | null
  senderName: string
  guest: boolean
  text: string
  createdAt: number
  senderDevice: string | null
  cloudId: string | null
}

interface Row {
  id: number
  room_id: number
  sender_id: number | null
  sender_name: string
  guest: number
  text: string
  created_at: number
  sender_device: string | null
  cloud_id: string | null
}

/**
 * Messages kept here and not in the cloud log yet, oldest first: new ones,
 * and all of the last 30 days when cloud chat was just turned on.
 * Proposal cards stay on this computer.
 */
export function listUnsentChatMessages(
  limit: number,
  now = Date.now(),
): UnsentChatMessage[] {
  return getRawDatabase()
    .query<Row, [number, number]>(
      `SELECT id, room_id, sender_id, sender_name, guest, text, created_at,
              sender_device, cloud_id
         FROM chat_messages
        WHERE cloud_seq IS NULL AND proposal_id IS NULL AND created_at >= ?
        ORDER BY id LIMIT ?`,
    )
    .all(now - CHAT_RETENTION_MS, limit)
    .map((row) => ({
      id: row.id,
      roomId: row.room_id,
      senderId: row.sender_id,
      senderName: row.sender_name,
      guest: row.guest === 1,
      text: row.text,
      createdAt: row.created_at,
      senderDevice: row.sender_device,
      cloudId: row.cloud_id,
    }))
}
