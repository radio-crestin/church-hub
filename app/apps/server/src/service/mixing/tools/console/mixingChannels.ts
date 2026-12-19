import { z } from 'zod'

import { mixerArg, reasonArg, stripKeyArg } from './schemas'
import { stripTargetOf } from './stripTargetOf'
import { WRITE_RULES } from './writeRules'
import { defineTool } from '../../mcp/defineTool'
import { writerOf } from '../../mcp/writerOf'
import { setChannels } from '../setChannels'

const groups = z.array(z.number().int().min(1))

export const mixingChannelsTool = defineTool({
  name: 'mixing_channels',
  description: `Organise the show, as one change set: strips' names, colours, mutes, levels (a balanced static mix), pan, DCA and mute groups, stereo links. For a new console layout, a rough mix, or grouping channels. ${WRITE_RULES}`,
  input: z.object({
    channels: z
      .array(
        z.object({
          target: stripKeyArg,
          name: z.string().optional(),
          color: z
            .string()
            .optional()
            .describe(
              "The console's colour names: OFF, RD, GN, YE, BL, MG, CY, WH (…i inverted)",
            ),
          on: z.boolean().optional(),
          level: z.number().optional().describe('dB'),
          pan: z.number().optional().describe('-100 (left) to 100 (right)'),
          dcas: groups
            .optional()
            .describe('All the DCA groups it belongs to, replacing the old'),
          muteGroups: groups
            .optional()
            .describe('All the mute groups it belongs to'),
          link: z
            .boolean()
            .optional()
            .describe('Links this odd channel with the next (a stereo pair)'),
        }),
      )
      .min(1),
    reason: reasonArg,
    mixer: mixerArg,
  }),
  permission: 'mixing.control',
  run: ({ channels, reason, mixer }, caller) =>
    setChannels(
      channels.map((channel) => ({
        ...channel,
        target: stripTargetOf(channel.target),
      })),
      writerOf(caller, reason ?? null, mixer),
    ),
})
