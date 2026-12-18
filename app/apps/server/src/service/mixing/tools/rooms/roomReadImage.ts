import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { ToolImage } from '../../mcp/types'
import { readPicture } from '../../rooms/readPicture'
import { requireRoom } from '../../rooms/requireRoom'
import { roomIdInput } from '../../rooms/schemas'

export const roomReadImageTool = defineTool({
  name: 'room_read_image',
  description:
    'See a room picture: returns it as a JPEG, its longest side at most maxSize pixels. Look at every new picture, then describe the room (room_set_description) and propose mic positions (room_set_mic_position).',
  input: z.object({
    roomId: roomIdInput,
    pictureId: z.string().min(1).describe('A picture id from room_get'),
    maxSize: z
      .number()
      .int()
      .min(32)
      .max(4096)
      .default(1600)
      .describe('Longest side in pixels (default 1600)'),
  }),
  permission: 'mixing.view',
  readOnly: true,
  run: async ({ roomId, pictureId, maxSize }) => {
    const room = requireRoom(roomId)
    const jpeg = await readPicture(room.id, pictureId, maxSize)
    const picture = room.pictures.find((p) => p.id === pictureId)
    return new ToolImage(
      jpeg,
      JSON.stringify({ roomId: room.id, ...picture }),
      'image/jpeg',
    )
  },
})
