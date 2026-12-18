import { z } from 'zod'

import { roomIdField } from './performerInputs'
import { defineTool } from '../../mcp/defineTool'
import { requireRoom } from '../../memory'
import { requirePerformer } from '../../performers'
import { linkStagePerformer, readStage, stageOf } from '../../stage'

export const roomLinkPerformerTool = defineTool({
  name: 'room_link_performer',
  description:
    'Put a performer on the stage, or change what they use there: micIds = the stage mics they usually sing into (a mic has one usual singer: giving it to someone takes it from the other), sourceIds = the instruments they play. For one song or event on another mic, use room_set_singer instead.',
  input: z.object({
    roomId: roomIdField,
    performerId: z.string().max(200).min(1),
    micIds: z
      .array(z.string().max(200))
      .max(100)
      .optional()
      .describe('Replaces their mics on this stage'),
    sourceIds: z
      .array(z.string().max(200))
      .max(100)
      .optional()
      .describe('Replaces their instruments on this stage'),
  }),
  permission: 'mixing.setup',
  run: ({ roomId, ...input }) => {
    requirePerformer(input.performerId)
    const room = requireRoom(roomId)
    linkStagePerformer(room.id, input)
    return {
      roomId: room.id,
      ...stageOf(readStage(room.id), input.performerId),
    }
  },
})
