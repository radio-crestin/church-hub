import { findRoom } from './findRoom'
import { readRooms } from './readRooms'
import type { Room } from './types'
import { MixingInputError } from '../console/mixingErrors'

/** The room with this id; an error naming the rooms there are otherwise. */
export function getRoom(roomId: string): Room {
  const room = findRoom(roomId)
  if (room) return room
  const known = readRooms().map((r) => `"${r.id}" (${r.name})`)
  throw new MixingInputError(
    `No room "${roomId}". The rooms: ${known.join(', ')} (room_list)`,
  )
}
