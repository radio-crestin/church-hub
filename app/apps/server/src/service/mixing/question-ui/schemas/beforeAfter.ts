import { z } from 'zod'

export const beforeAfterSchema = z.object({
  type: z.literal('before-after'),
  beforeLabel: z.string().max(30).optional().describe('Default "Before"'),
  afterLabel: z.string().max(30).optional().describe('Default "After"'),
  rows: z
    .array(
      z.object({
        name: z.string().min(1).max(40).describe('"Ch 5 high-pass"'),
        before: z.string().max(40).describe('"80 Hz"'),
        after: z.string().max(40).describe('"120 Hz"'),
      }),
    )
    .min(1)
    .max(12),
})
