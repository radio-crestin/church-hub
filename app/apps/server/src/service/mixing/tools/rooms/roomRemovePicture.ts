import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { removePicture } from '../../rooms/removePicture'
import { requireRoom } from '../../rooms/requireRoom'
import { roomIdInput } from '../../rooms/schemas'

export const roomRemovePictureTool = defineTool({
  name: 'room_remove_picture',
  description:
    'Delete a room picture and its stored copy (only when the user asks); returns the pictures left.',
  input: z.object({ roomId: roomIdInput, pictureId: z.string().min(1) }),
  permission: 'mixing.setup',
  run: ({ roomId, pictureId }) =>
    removePicture(requireRoom(roomId).id, pictureId),
})
