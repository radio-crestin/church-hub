import { findChatRoom } from './listChatRooms'
import type { ChatRoom } from './types'
import { getRawDatabase } from '../../db'

/** Adds a room (no id) or renames one; null when that room is gone. */
export function upsertChatRoom(room: {
  id?: number
  name: string
}): ChatRoom | null {
  const db = getRawDatabase()
  if (room.id === undefined) {
    const { lastInsertRowid } = db
      .query('INSERT INTO chat_rooms (name, created_at) VALUES (?, ?)')
      .run(room.name, Date.now())
    return findChatRoom(Number(lastInsertRowid))
  }
  db.query('UPDATE chat_rooms SET name = ? WHERE id = ?').run(
    room.name,
    room.id,
  )
  return findChatRoom(room.id)
}
