import { z } from 'zod'

import { stripKeySchema } from './stripKey'

const stripValuesSchema = z.object({
  level: z
    .number()
    .min(-90)
    .max(10)
    .optional()
    .describe('Fader, dB (-90 is -∞)'),
  pan: z
    .number()
    .min(-100)
    .max(100)
    .optional()
    .describe('-100 left, 100 right'),
  muted: z.boolean().optional(),
})

export const stripSchema = z
  .object({
    type: z.literal('strip'),
    name: z.string().max(40).optional().describe('"Lead Vox"'),
    ...stripValuesSchema.shape,
    before: stripValuesSchema
      .optional()
      .describe('Its fader, pan and mute now, drawn as a faint cap and arc'),
    of: stripKeySchema.optional(),
  })
  .refine((ui) => ui.level !== undefined || ui.of, {
    message: 'Give the level, or `of` to show a strip as it is',
  })
