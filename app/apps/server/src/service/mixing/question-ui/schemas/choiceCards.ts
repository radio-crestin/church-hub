import { z } from 'zod'

export const choiceCardsSchema = z.object({
  type: z.literal('choice-cards'),
  multiSelect: z.boolean().default(false),
  cards: z
    .array(
      z.object({
        label: z.string().min(1).max(60),
        description: z.string().max(200).optional(),
        details: z
          .array(z.string().min(1).max(60))
          .max(4)
          .optional()
          .describe('Short facts, one per line: "Dynamic · cardioid"'),
        recommended: z.boolean().default(false),
      }),
    )
    .min(2)
    .max(6),
})
