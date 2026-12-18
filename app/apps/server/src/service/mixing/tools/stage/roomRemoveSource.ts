import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { removeStageSource } from '../../stage'
import { roomIdField } from '../performers/performerInputs'

export const roomRemoveSourceTool = defineTool({
  name: 'room_remove_source',
  description:
    "Take a source off the stage. Its mics stay, aimed at nothing; a kit's drums become sources of their own. The result lists what was unlinked.",
  input: z.object({
    roomId: roomIdField,
    sourceId: z.string().max(200).min(1),
  }),
  permission: 'mixing.setup',
  run: ({ roomId, sourceId }) => removeStageSource(roomId, sourceId),
})
