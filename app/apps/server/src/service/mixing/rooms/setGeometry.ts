import { changeRoom } from './changeRoom'
import { compileGeometry, dimensionsOf } from './geometry'
import type { Room, RoomGeometryInput } from './types'

/** Stores the room's 3D model (null removes it); its dimensions follow the model's bounds. */
export function setGeometry(
  roomId: string,
  input: RoomGeometryInput | null,
): Room {
  const geometry = input && compileGeometry(input)
  return changeRoom(roomId, (room) => {
    if (geometry) {
      room.geometry = geometry
      room.dimensions = dimensionsOf(geometry)
    } else {
      delete room.geometry
    }
  })
}
