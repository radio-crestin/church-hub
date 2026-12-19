import { z } from 'zod'

/** One band, as the console's EQ has it. */
export const eqBandSchema = z.object({
  type: z
    .enum(['peq', 'lowshelf', 'highshelf', 'highpass', 'lowpass'])
    .default('peq'),
  f: z.number().min(20).max(20000).describe('Frequency, Hz'),
  g: z.number().min(-24).max(24).default(0).describe('Gain, dB'),
  q: z.number().min(0.1).max(20).default(1),
})

export const eqCurveSchema = z.object({
  type: z.literal('eq-curve'),
  label: z.string().max(60).optional().describe('"Ch 5 · Worship leader"'),
  bands: z.array(eqBandSchema).min(1).max(8).describe('The curve to show'),
  before: z
    .array(eqBandSchema)
    .max(8)
    .optional()
    .describe('The curve as it is now, drawn faint behind'),
})
