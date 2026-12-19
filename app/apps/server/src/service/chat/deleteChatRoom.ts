import { getRawDatabase } from '../../db'

/**
 * Deletes a room with its messages and guest links. The last room stays:
 * there is always one to write in.
 */
export function deleteChatRoom(id: number): 'deleted' | 'missing' | 'last' {
  const db = getRawDatabase()
  return db.transaction(() => {
    const rooms = db
      .query<{ id: number }, []>('SELECT id FROM chat_rooms')
      .all()
    if (!rooms.some((room) => room.id === id)) return 'missing'
    if (rooms.length === 1) return 'last'
    db.query('DELETE FROM chat_messages WHERE room_id = ?').run(id)
    db.query('DELETE FROM chat_links WHERE room_id = ?').run(id)
    db.query('DELETE FROM chat_rooms WHERE id = ?').run(id)
    return 'deleted'
  })()
}
