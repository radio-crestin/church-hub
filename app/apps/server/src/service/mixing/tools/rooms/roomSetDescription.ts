import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { requireRoom } from '../../rooms/requireRoom'
import { roomIdInput } from '../../rooms/schemas'
import { updateRoom } from '../../rooms/updateRoom'

export const roomSetDescriptionTool = defineTool({
  name: 'room_set_description',
  description:
    "Replace the room's written description: your own account of the space (shape, surfaces, furniture, treatment, likely acoustic problems), written from its pictures (room_read_image), its dimensions and its memory (room_memory_get). Refresh it when new pictures or measurements change the picture.",
  input: z.object({ roomId: roomIdInput, description: z.string().min(1) }),
  permission: 'mixing.setup',
  run: ({ roomId, description }) =>
    updateRoom(requireRoom(roomId).id, { description }),
})
