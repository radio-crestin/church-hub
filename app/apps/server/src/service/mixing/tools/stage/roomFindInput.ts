import { z } from 'zod'

import { MixingInputError } from '../../console/mixingErrors'
import { defineTool } from '../../mcp/defineTool'
import { findStageInput } from '../../stage'
import { roomIdField } from '../performers/performerInputs'

export const roomFindInputTool = defineTool({
  name: 'room_find_input',
  description:
    "Look up what is plugged into a channel, or which channel a mic or source is on, before tuning it. Give one of channel, micId or sourceId. Returns the channels involved (each with a starting HPF range and what to listen for, from the source kind and the mic type), the mics and sources (a kit with its pieces), micPairs = mics on one source (and a drum mic against its kit's overheads) with the arrival difference and whether they face each other (polarity), diPairs = a close mic and the DI of the same source (how much to delay the DI), and warnings (nothing linked, two things on one channel; with the console connected also phantom off on a condenser, on for a ribbon, an input shared by channels). With the console connected each channel has live = its real input socket, gain and phantom; micProfiles = each linked mic's library profile (response features with their source, a starting compensation EQ, its pattern's nulls). Start the channel EQ from micProfiles and the source kind together; confirm by ear and on the meters.",
  input: z.object({
    roomId: roomIdField,
    channel: z.number().int().min(1).max(32).optional(),
    micId: z.string().max(200).min(1).optional(),
    sourceId: z.string().max(200).min(1).optional(),
  }),
  permission: 'mixing.view',
  readOnly: true,
  run: ({ roomId, channel, micId, sourceId }) => {
    const query =
      channel !== undefined
        ? { channel }
        : micId
          ? { micId }
          : sourceId
            ? { sourceId }
            : undefined
    if (!query) throw new MixingInputError('Give channel, micId or sourceId')
    return findStageInput(roomId, query)
  },
})
