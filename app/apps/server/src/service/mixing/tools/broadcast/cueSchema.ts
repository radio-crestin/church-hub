import { z } from 'zod'

export const timelineArg = z
  .array(
    z.object({
      at: z.number().min(0).describe('Seconds into the recording'),
      open: z
        .array(z.string())
        .describe('The channels open from then on, by name'),
    }),
  )
  .describe(
    "Which channels are open when, standing in for the console's mutes (recording_timeline gives one from the session)",
  )

export const spanArg = z.object({
  name: z.string().min(1),
  start: z.number().min(0),
  end: z.number().min(0),
  speech: z
    .boolean()
    .optional()
    .describe('Measured as speech (dialogue loudness)'),
})
