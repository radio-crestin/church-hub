import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { requireRoom } from '../../rooms/requireRoom'
import { roomIdInput } from '../../rooms/schemas'
import { updatePicture } from '../../rooms/updatePicture'

export const roomUpdatePictureTool = defineTool({
  name: 'room_update_picture',
  description: "Change a room picture's caption (empty removes it).",
  input: z.object({
    roomId: roomIdInput,
    pictureId: z.string().min(1),
    caption: z.string(),
  }),
  permission: 'mixing.setup',
  run: ({ roomId, pictureId, caption }) =>
    updatePicture(requireRoom(roomId).id, pictureId, caption),
})
