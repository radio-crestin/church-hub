import { MixingInputError } from '../../console/mixingErrors'
import { roomGeometry } from '../../rooms/roomGeometry'
import type { Room, RoomGeometry } from '../../rooms/types'

/** The room's 3D model (or its box from the dimensions); refused when it has neither, as the acoustics need one. */
export function requireRoomGeometry(room: Room): RoomGeometry {
  const geometry = roomGeometry(room)
  if (!geometry) {
    throw new MixingInputError(
      `Room "${room.name}" has neither a 3D model nor dimensions: set them first (room_set_geometry or room_update)`,
    )
  }
  return geometry
}
