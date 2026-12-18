import { z } from 'zod'

import { roomIdField } from './performerInputs'
import { defineTool } from '../../mcp/defineTool'
import { requireRoom } from '../../memory'
import { unlinkStagePerformer } from '../../stage'

export const roomUnlinkPerformerTool = defineTool({
  name: 'room_unlink_performer',
  description:
    'Take a performer off the stage (they keep their profile, saved settings and notes).',
  input: z.object({
    roomId: roomIdField,
    performerId: z.string().max(200).min(1),
  }),
  permission: 'mixing.setup',
  run: ({ roomId, performerId }) => {
    const room = requireRoom(roomId)
    return {
      roomId: room.id,
      performers: unlinkStagePerformer(room.id, performerId),
    }
  },
})
