import { getRawDatabase } from '../../db'

/** Clears a room for everyone: all its messages go; how many. */
export function deleteChatRoomMessages(roomId: number): number {
  return getRawDatabase()
    .query('DELETE FROM chat_messages WHERE room_id = ?')
    .run(roomId).changes
}
