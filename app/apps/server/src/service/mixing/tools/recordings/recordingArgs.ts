import { z } from 'zod'

export const recordingIdArg = z
  .string()
  .describe('Recording id (recording_list)')

export const sourceArg = z
  .enum(['channels', 'sockets'])
  .default('channels')
  .describe(
    'X Air: "channels" (default) records one track per channel strip (USB sends at tap IN, after the input patch); "sockets" records the analog input sockets themselves (tap AIN, before the patch), e.g. a socket no channel takes. Only when the user asks for sockets.',
  )

export const trackSettingsArg = z
  .array(
    z.object({
      index: z
        .number()
        .int()
        .min(1)
        .describe('Track number (the USB channel it was recorded on)'),
      channel: z
        .number()
        .int()
        .min(1)
        .optional()
        .describe(
          'Console channel it plays into (default: the channel that took what it recorded)',
        ),
      mute: z.boolean().optional(),
      solo: z.boolean().optional(),
    }),
  )
  .optional()

export const loopArg = z
  .object({ startMs: z.number().min(0), endMs: z.number().min(0) })
  .refine((loop) => loop.endMs > loop.startMs, 'The loop ends after it starts')
  .nullable()
  .optional()
  .describe(
    'Loop this region (ms from the start, e.g. a section from recording_analyze); null to stop looping',
  )

export const noteTrackArg = z
  .number()
  .int()
  .min(1)
  .describe('The track it is about; leave out for all tracks')

export const noteByArg = z
  .enum(['agent', 'user'])
  .optional()
  .describe(
    '"user" when it is a person\'s own words (the app sends this); agents leave it out',
  )
