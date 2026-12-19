import { z } from 'zod'

export const ringoutNotchSchema = z.object({
  hz: z.number().min(20).max(20000),
  gainDb: z.number().min(-24).max(0).describe('How deep, dB'),
  q: z.number().min(0.1).max(30).default(8),
})

export const ringoutSchema = z
  .object({
    type: z.literal('ringout'),
    label: z
      .string()
      .max(60)
      .optional()
      .describe('"Pastor’s mic into the mains"'),
    notches: z.array(ringoutNotchSchema).max(16).default([]),
    rings: z
      .array(z.number().min(20).max(20000))
      .max(16)
      .default([])
      .describe('Feedback heard with no notch yet, Hz'),
    ringOutId: z
      .string()
      .min(1)
      .max(80)
      .optional()
      .describe('A ring-out run (ringout_* tools): its notches'),
  })
  .refine(
    (ui) => ui.notches.length > 0 || ui.rings.length > 0 || ui.ringOutId,
    {
      message: 'Give the notches or rings, or a ringOutId',
    },
  )
