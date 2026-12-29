import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { listStageInputs } from '../../stage'
import { roomIdField } from '../performers/performerInputs'

export const roomListInputsTool = defineTool({
  name: 'room_list_inputs',
  description:
    "List the console's input channels a mic or a DI can be plugged into (X32/M32: 32, X Air: 16, WING: 40), to fill room_set_mic input and room_set_source inputs. With the console connected each channel's name, its source (\"Ch 3 'Gtr' ← In 3\", \"USB 5\") and its preamp (gainDb, phantom) are read live through the input patch: input = the socket the channel really takes (on an X Air or a WING any channel can take any socket, so Ch N is not always In N), sharesInputWith = other channels on the same socket (one preamp). Quote these, never assume channel = input. Each channel lists the stage's mics and sources on it (linked), so a line check can go by name.",
  input: z.object({
    roomId: roomIdField,
    mixerType: z
      .enum(['x32', 'xair'])
      .optional()
      .describe(
        "Without a connected console: list this kind of console's default channels",
      ),
  }),
  permission: 'mixing.view',
  readOnly: true,
  run: (query) => listStageInputs(query),
})
