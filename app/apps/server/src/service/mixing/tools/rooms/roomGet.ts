import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { activeRoomId } from '../../rooms/activeRoomId'
import { positionWarnings } from '../../rooms/positionWarnings'
import { requireRoom } from '../../rooms/requireRoom'
import { COORDINATES, roomIdInput } from '../../rooms/schemas'

export const roomGetTool = defineTool({
  name: 'room_get',
  description: `Everything saved about a room. Read it BEFORE measuring or tuning: its dimensions and 3D model, materials, speakers (positions, aim, the mixer outputs that drive them), measurement-mic positions, pictures (room_read_image shows one; then write or refresh the description with room_set_description) and the measurement history. What past sessions learned is in room_memory_get. ${COORDINATES}`,
  input: z.object({ roomId: roomIdInput }),
  permission: 'mixing.view',
  readOnly: true,
  run: ({ roomId }) => {
    const room = requireRoom(roomId)
    const warnings = positionWarnings(room)
    return {
      ...room,
      active: room.id === activeRoomId(),
      ...(warnings.length > 0 && { positionWarnings: warnings }),
    }
  },
})
