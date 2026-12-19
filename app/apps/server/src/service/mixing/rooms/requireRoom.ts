import { activeRoomId } from './activeRoomId'
import { getRoom } from './getRoom'
import type { Room } from './types'

/** The room with this id, or the active console's room when none is given. */
export function requireRoom(roomId?: string): Room {
  return getRoom(roomId ?? activeRoomId())
}
