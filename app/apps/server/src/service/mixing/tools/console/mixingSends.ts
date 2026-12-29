import { z } from 'zod'

import { mixerArg, reasonArg } from './schemas'
import { WRITE_RULES } from './writeRules'
import { defineTool } from '../../mcp/defineTool'
import { writerOf } from '../../mcp/writerOf'
import { setSends } from '../setSends'

export const mixingSendsTool = defineTool({
  name: 'mixing_sends',
  description: `Monitor (wedge, in-ear) and FX sends: each channel's send into a bus, as one change set: on, level, pan, and where it taps the channel. For a musician asking for more or less of something, setting up monitors, or feeding an effect. X Air sends have no on switch: set level -90 instead. ${WRITE_RULES}`,
  input: z.object({
    sends: z
      .array(
        z.object({
          channel: z.number().int().min(1),
          bus: z
            .number()
            .int()
            .min(1)
            .describe(
              'The bus it feeds (X Air: 7-10 are its FX sends; a WING feeds an effect through a bus)',
            ),
          on: z.boolean().optional(),
          level: z.number().optional().describe('dB, -90 is off'),
          pan: z.number().optional(),
          type: z
            .string()
            .optional()
            .describe(
              'X32: where it taps (IN/LC, PreEQ, PostEQ, PRE, POST, GRP); WING: PRE, POST or GRP',
            ),
          tap: z.string().optional().describe('X Air: where it taps'),
        }),
      )
      .min(1),
    reason: reasonArg,
    mixer: mixerArg,
  }),
  permission: 'mixing.control',
  run: ({ sends, reason, mixer }, caller) =>
    setSends(sends, writerOf(caller, reason ?? null, mixer)),
})
