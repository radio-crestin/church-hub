import { changeRoom } from './changeRoom'
import type { RoomPatch } from './schemas'
import type { Room } from './types'
import { MixingInputError } from '../console/mixingErrors'

/** Changes the fields given; null clears the measurement mic. The id stays. */
export function updateRoom(roomId: string, patch: RoomPatch): Room {
  return changeRoom(roomId, (room) => {
    if (patch.dimensions !== undefined && room.geometry) {
      throw new MixingInputError(
        'This room has a 3D model, which sets its dimensions: change the model with room_set_geometry (or clear it first)',
      )
    }
    if (patch.name !== undefined) room.name = patch.name
    if (patch.dimensions !== undefined) room.dimensions = patch.dimensions
    if (patch.materials !== undefined) room.materials = patch.materials
    if (patch.description !== undefined) room.description = patch.description
    if (patch.micProfileId === null) delete room.micProfileId
    else if (patch.micProfileId !== undefined)
      room.micProfileId = patch.micProfileId
  })
}
