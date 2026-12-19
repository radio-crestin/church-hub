import { z } from 'zod'

export const numberInputSchema = z
  .object({
    type: z.literal('number'),
    label: z.string().min(1).max(60).describe('"Monitor level"'),
    min: z.number(),
    max: z.number(),
    step: z.number().positive().default(1),
    value: z.number().optional().describe('Where it starts; default min'),
    unit: z.string().max(10).optional().describe('"dB", "Hz", "cm"'),
    slider: z.boolean().default(true).describe('false: a number box only'),
  })
  .refine((ui) => ui.min < ui.max, { message: 'min < max' })
