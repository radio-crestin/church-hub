import { z } from 'zod'

import { stripKeySchema } from './stripKey'

const bandsSchema = z
  .array(z.number().min(-15).max(15))
  .length(31)
  .describe('31 gains, dB, from 20 Hz to 20 kHz in thirds of an octave')

export const geqSchema = z
  .object({
    type: z.literal('geq'),
    label: z.string().max(60).optional().describe('"Main · graphic EQ"'),
    bands: bandsSchema.optional(),
    before: bandsSchema
      .optional()
      .describe('As it is now, drawn as faint caps'),
    of: stripKeySchema
      .optional()
      .describe('A bus or the main with a graphic EQ (X Air: geq/*)'),
  })
  .refine((ui) => ui.bands || ui.of, {
    message: 'Give the 31 bands, or `of` to show a graphic EQ as it is',
  })
