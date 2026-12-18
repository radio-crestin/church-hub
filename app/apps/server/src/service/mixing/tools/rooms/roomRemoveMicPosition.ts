import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { removeMicPosition } from '../../rooms/removeMicPosition'
import { requireRoom } from '../../rooms/requireRoom'
import { roomIdInput } from '../../rooms/schemas'

export const roomRemoveMicPositionTool = defineTool({
  name: 'room_remove_mic_position',
  description:
    'Remove a measurement-mic position from the room (speakers meant for it lose the link); returns the positions left.',
  input: z.object({ roomId: roomIdInput, micPositionId: z.string().min(1) }),
  permission: 'mixing.setup',
  run: ({ roomId, micPositionId }) =>
    removeMicPosition(requireRoom(roomId).id, micPositionId),
})
