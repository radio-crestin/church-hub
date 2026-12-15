import type { ChatRoom } from './types'
import { getRawDatabase } from '../../db'

interface ChatRoomRow {
  id: number
  name: string
  created_at: number
  last_id: number | null
  last_sender_id: number | null
  last_guest: number | null
  last_created_at: number | null
}

/** Every room, oldest first, each with its newest message. */
export function listChatRooms(): ChatRoom[] {
  return getRawDatabase()
    .query<ChatRoomRow, []>(
      `SELECT r.id, r.name, r.created_at,
              m.id AS last_id, m.sender_id AS last_sender_id, m.guest AS last_guest,
              m.created_at AS last_created_at
         FROM chat_rooms r
         LEFT JOIN chat_messages m ON m.id =
           (SELECT MAX(id) FROM chat_messages WHERE room_id = r.id)
        ORDER BY r.id`,
    )
    .all()
    .map((row) => ({
      id: row.id,
      name: row.name,
      createdAt: row.created_at,
      last:
        row.last_id === null || row.last_created_at === null
          ? null
          : {
              id: row.last_id,
              senderId: row.last_sender_id,
              guest: row.last_guest === 1,
              createdAt: row.last_created_at,
            },
    }))
}

/** The room with that id, or null. */
export function findChatRoom(id: number): ChatRoom | null {
  return listChatRooms().find((room) => room.id === id) ?? null
}
