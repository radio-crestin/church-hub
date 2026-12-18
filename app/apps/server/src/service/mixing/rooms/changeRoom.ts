import { getRoom } from './getRoom'
import type { Room } from './types'
import { upsertRoom } from './upsertRoom'

/** Reads a room, lets `change` edit it, and stores it with its new update time. */
export function changeRoom(roomId: string, change: (room: Room) => void): Room {
  const room = getRoom(roomId)
  change(room)
  room.updatedAt = new Date().toISOString()
  return upsertRoom(room)
}
