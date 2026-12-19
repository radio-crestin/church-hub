import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { deleteRoom } from '../../rooms/deleteRoom'

export const roomDeleteTool = defineTool({
  name: 'room_delete',
  description:
    'Delete a room with its pictures, measurements and memory. Only when the user explicitly asks; confirm: true. The last room stays (rename it instead); consoles that mixed in it go back to the first room.',
  input: z.object({
    roomId: z.string().min(1).describe('The room id from room_list'),
    confirm: z.literal(true).describe('Must be true'),
  }),
  permission: 'mixing.setup',
  run: ({ roomId }) => {
    deleteRoom(roomId)
    return { deleted: roomId }
  },
})
