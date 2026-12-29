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
  description: `Organise the show, as one change set: strips' names, colours, mutes, levels (a balanced static mix), pan, DCA and mute groups, stereo links, Main L/R assign; on an X Air a channel's input socket, USB return and automix. For a new console layout, a rough mix, or grouping channels. ${WRITE_RULES}`,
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
              'The console\'s colour names: OFF, RD, GN, YE, BL, MG, CY, WH (…i inverted); a WING: Indigo, Blue, Teal, Green, Yellow, Red, Orange, White… (osc_list_parameters "ch/01/config")',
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
          lr: z
            .boolean()
            .optional()
            .describe('Assigned to Main L/R (X Air mix/lr)'),
          insrc: z
            .string()
            .optional()
            .describe(
              'X Air: the input socket a channel takes: In01-In16, L, R (aux in) or OFF. Routing: needs mixing.setup',
            ),
          rtnsrc: z
            .string()
            .optional()
            .describe(
              'X Air: the USB return it plays when rtnsw is on: U01-U18 (a channel), U0102…U1718 (an aux or FX return). Routing: needs mixing.setup',
            ),
          rtnsw: z
            .boolean()
            .optional()
            .describe(
              'X Air: plays its USB return instead of its input. Routing: needs mixing.setup',
            ),
          rtntrim: z
            .number()
            .optional()
            .describe('X Air: the USB return trim, dB (-18 to 18)'),
          automix: z
            .object({
              group: z.enum(['OFF', 'X', 'Y']).optional(),
              weight: z.number().optional().describe('dB, -12 to 12'),
            })
            .optional()
            .describe("X Air: the channel's automix group and weight"),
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
