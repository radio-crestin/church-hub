import { z } from 'zod'

import { stripKeySchema } from './stripKey'

/** A compressor's or gate's settings: what its transfer curve is drawn from. */
const dynamicsValuesSchema = z.object({
  threshold: z.number().min(-80).max(0).optional().describe('dB'),
  ratio: z.number().min(1).max(100).optional().describe('Compressor: 4 is 4:1'),
  knee: z
    .number()
    .min(0)
    .max(5)
    .optional()
    .describe('Compressor: the console’s knee, 0 (hard) to 5'),
  expander: z
    .boolean()
    .optional()
    .describe('Compressor in expander mode (dyn/mode EXP)'),
  range: z
    .number()
    .min(0)
    .max(80)
    .optional()
    .describe('Gate: how far down, dB'),
  mode: z
    .enum(['EXP2', 'EXP3', 'EXP4', 'GATE', 'DUCK'])
    .optional()
    .describe('Gate'),
})

export const dynamicsSchema = z
  .object({
    type: z.literal('dynamics'),
    label: z.string().max(60).optional().describe('"Ch 1 · Pastor"'),
    device: z.enum(['compressor', 'gate']).default('compressor'),
    ...dynamicsValuesSchema.shape,
    before: dynamicsValuesSchema
      .optional()
      .describe('How it is set now, drawn dashed behind'),
    of: stripKeySchema.optional(),
  })
  .refine((ui) => ui.threshold !== undefined || ui.of, {
    message: 'Give the threshold, or `of` to show a strip’s as it is',
  })
