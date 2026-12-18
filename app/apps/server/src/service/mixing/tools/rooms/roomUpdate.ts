import { activeInput } from './activeInput'
import { defineTool } from '../../mcp/defineTool'
import { requireRoom } from '../../rooms/requireRoom'
import { roomIdInput, roomPatchInput } from '../../rooms/schemas'
import { setActiveRoom } from '../../rooms/setActiveRoom'
import { updateRoom } from '../../rooms/updateRoom'

export const roomUpdateTool = defineTool({
  name: 'room_update',
  description:
    "Change a room's name, dimensions, materials or measurement mic, or make it the active console's room (active: true). Only the fields given change; the id stays after a rename. A room with a 3D model takes its dimensions from it (room_set_geometry).",
  input: roomPatchInput
    .omit({ description: true })
    .extend({ roomId: roomIdInput, active: activeInput }),
  permission: 'mixing.setup',
  run: ({ roomId, active, ...patch }) => {
    const id = requireRoom(roomId).id
    const room = updateRoom(id, patch)
    if (active) setActiveRoom(id)
    return room
  },
})
