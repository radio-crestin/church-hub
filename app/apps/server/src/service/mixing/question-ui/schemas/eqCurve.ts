import { z } from 'zod'

import { stripKeySchema } from './stripKey'

/** One band, as the console's EQ has it. */
export const eqBandSchema = z.object({
  type: z
    .enum(['peq', 'lowshelf', 'highshelf', 'highpass', 'lowpass'])
    .default('peq'),
  f: z.number().min(20).max(20000).describe('Frequency, Hz'),
  g: z.number().min(-24).max(24).default(0).describe('Gain, dB'),
  q: z.number().min(0.1).max(20).default(1),
})

/** A spectrum drawn under the curve: what a channel or the room sounds like. */
export const spectrumPointSchema = z.object({
  f: z.number().min(20).max(20000).describe('Hz'),
  db: z.number().min(-160).max(40).describe('Level, dB'),
})

export const eqCurveSchema = z
  .object({
    type: z.literal('eq-curve'),
    label: z.string().max(60).optional().describe('"Ch 5 · Worship leader"'),
    bands: z
      .array(eqBandSchema)
      .max(8)
      .default([])
      .describe('The curve to show (with `of`: the curve you would set)'),
    before: z
      .array(eqBandSchema)
      .max(8)
      .optional()
      .describe('The curve as it is now, drawn dashed behind'),
    of: stripKeySchema.optional(),
    spectrum: z
      .array(spectrumPointSchema)
      .max(512)
      .optional()
      .describe(
        "A spectrum to draw faint under the curves (audio_analyze's or the RTA's), low to high",
      ),
  })
  .refine((ui) => ui.bands.length > 0 || ui.of, {
    message: 'Give the bands, or `of` to show a strip’s EQ as it is',
  })
