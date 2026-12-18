import { z } from 'zod'

/** The mix to monitor: Main L/R or a bus. */
export const mixArg = z
  .discriminatedUnion('kind', [
    z.object({ kind: z.literal('main') }),
    z.object({
      kind: z.literal('bus'),
      number: z.number().int().min(1).max(16),
    }),
  ])
  .describe(
    'The mix: { kind: "main" } (Main L/R, two USB channels) or { kind: "bus", number } (X Air 1-6, X32 1-16; one channel)',
  )

export const usbSendArg = z
  .number()
  .int()
  .min(1)
  .max(32)
  .optional()
  .describe(
    'The first USB send to use (Main R takes the next); chosen when left out. Name one only after asking, when the plan says none is free',
  )
