import { z } from 'zod'

export const checklistSchema = z.object({
  type: z.literal('checklist'),
  items: z
    .array(
      z.object({
        label: z.string().min(1).max(100),
        detail: z.string().max(160).optional(),
        checked: z.boolean().default(false),
      }),
    )
    .min(1)
    .max(20),
})
