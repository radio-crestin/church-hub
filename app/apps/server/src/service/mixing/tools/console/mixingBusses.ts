import { z } from 'zod'

import { mixerArg, mixParamValueSchema, reasonArg } from './schemas'
import { WRITE_RULES } from './writeRules'
import { defineTool } from '../../mcp/defineTool'
import { writerOf } from '../../mcp/writerOf'
import { setBuses } from '../setBuses'

export const mixingBussesTool = defineTool({
  name: 'mixing_busses',
  description: `Bus structure and processing, as one change set: names, colours, mutes, levels, pan, stereo links, and any other parameter of a bus (its compressor, its sends into matrices). For planning buses and subgroups, drum or vocal bus compression, matrices for fills and recordings. ${WRITE_RULES}`,
  input: z.object({
    buses: z
      .array(
        z.object({
          number: z.number().int().min(1),
          name: z.string().optional(),
          color: z.string().optional().describe("The console's colour name"),
          on: z.boolean().optional(),
          level: z.number().optional().describe('dB'),
          pan: z.number().optional(),
          link: z
            .boolean()
            .optional()
            .describe('Links this odd bus with the next (a stereo pair)'),
          values: z
            .record(z.string(), mixParamValueSchema)
            .optional()
            .describe(
              'Any other parameter by its path: { "dyn/on": true, "mix/01/level": -10 } (into matrix 1)',
            ),
        }),
      )
      .min(1),
    reason: reasonArg,
    mixer: mixerArg,
  }),
  permission: 'mixing.control',
  run: ({ buses, reason, mixer }, caller) =>
    setBuses(buses, writerOf(caller, reason ?? null, mixer)),
})
