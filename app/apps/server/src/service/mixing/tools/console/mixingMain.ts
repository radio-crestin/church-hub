import { z } from 'zod'

import { mixerArg, mixParamValueSchema, reasonArg } from './schemas'
import { WRITE_RULES } from './writeRules'
import { defineTool } from '../../mcp/defineTool'
import { writerOf } from '../../mcp/writerOf'
import { setMain } from '../setMain'

export const mixingMainTool = defineTool({
  name: 'mixing_main',
  description: `The main mix, as one change set: level, balance, and its processing (EQ, compression, limiting). For headroom, overall tone and level, loudness for the room or the stream. An agent can't mute or lower the main. ${WRITE_RULES}`,
  input: z.object({
    on: z.boolean().optional(),
    level: z.number().optional().describe('dB'),
    pan: z.number().optional().describe('Balance'),
    values: z
      .record(z.string(), mixParamValueSchema)
      .optional()
      .describe(
        'Any other parameter of the main by its path: { "dyn/thr": -12, "eq/1/g": -2 }',
      ),
    reason: reasonArg,
    mixer: mixerArg,
  }),
  permission: 'mixing.control',
  run: ({ reason, mixer, ...main }, caller) =>
    setMain(main, writerOf(caller, reason ?? null, mixer)),
})
