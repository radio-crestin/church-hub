import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { removeStageMic } from '../../stage'
import { roomIdField } from '../performers/performerInputs'

export const roomRemoveMicTool = defineTool({
  name: 'room_remove_mic',
  description:
    'Take a mic off the stage (and off the performers who sang into it). Returns the mics left.',
  input: z.object({ roomId: roomIdField, micId: z.string().max(200).min(1) }),
  permission: 'mixing.setup',
  run: ({ roomId, micId }) => removeStageMic(roomId, micId),
})
