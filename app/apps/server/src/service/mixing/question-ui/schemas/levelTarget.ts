import { z } from 'zod'

export const levelTargetSchema = z
  .object({
    type: z.literal('level-target'),
    label: z.string().min(1).max(60).describe('"Pastor\'s mic, peaks"'),
    unit: z.enum(['dBFS', 'dB', 'dB SPL', 'LUFS']).default('dBFS'),
    value: z.number().min(-140).max(140).optional().describe('Where it is now'),
    min: z.number().min(-140).max(140).describe('The target range, low end'),
    max: z.number().min(-140).max(140).describe('The target range, high end'),
    scaleMin: z.number().min(-140).max(140).default(-60),
    scaleMax: z.number().min(-140).max(140).default(0),
  })
  .refine((ui) => ui.min <= ui.max && ui.scaleMin < ui.scaleMax, {
    message: 'min ≤ max, and scaleMin < scaleMax',
  })
