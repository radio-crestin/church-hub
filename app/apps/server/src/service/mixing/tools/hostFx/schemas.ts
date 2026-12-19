import { z } from 'zod'

import { deviceIdArg } from '../console/schemas'

export const slotIdArg = z
  .string()
  .min(1)
  .describe(
    'The slot\'s id (default for a plan: its name in lowercase-with-dashes, "vocal-plate")',
  )

export const confirmArg = z
  .boolean()
  .optional()
  .describe(
    "Only after the person explicitly confirmed it: put a send's return (or an insert) on a channel that is in use (named, the preacher's, or playing another USB return). Never set it on your own. A person in the app picks the channel themselves and needs no confirm.",
  )

export const returnToArg = z
  .union([
    z.number().int().min(1),
    z.literal('aux'),
    z.object({
      kind: z.literal('fxreturn'),
      number: z.number().int().min(1).max(4),
    }),
  ])
  .optional()
  .describe(
    'send: the channel the effect comes back on; "aux" (X Air aux return, stereo on USB 17-18); or { kind: "fxreturn", number: 1-4 } (X Air FX return N, stereo on a free aligned USB pair: it plays the effect instead of FX N, keeping all 16 channels free; it takes over FX N\'s return)',
  )

/** What every slot tool takes: the request a plan or apply routes. */
export const slotArgs = {
  deviceId: deviceIdArg,
  kind: z
    .enum(['send', 'insert'])
    .describe(
      '"send": a bus feeds the effect, which returns on a channel; "insert": a channel goes through the effect',
    ),
  bus: z
    .number()
    .int()
    .min(1)
    .optional()
    .describe('send: the mix bus that feeds the effect (X Air 1-6, X32 1-16)'),
  fxSend: z
    .number()
    .int()
    .min(1)
    .max(4)
    .optional()
    .describe('send, X Air only: the FX send 1-4 instead of a bus'),
  channel: z
    .number()
    .int()
    .min(1)
    .optional()
    .describe(
      'insert: the channel the effect goes into (X Air 1-16, X32 1-32)',
    ),
  returnTo: returnToArg,
  stereo: z
    .boolean()
    .optional()
    .describe('send: come back in stereo on returnTo and the next channel'),
  usbSend: z
    .number()
    .int()
    .min(1)
    .optional()
    .describe(
      "The USB send (console → computer) the engine reads. Omitted (X Air): a free one, never one carrying a named channel or the preacher's. Give it only after the person chose one from needsChoice",
    ),
  usbReturn: z
    .number()
    .int()
    .min(1)
    .max(17)
    .optional()
    .describe(
      'send to an FX return: the odd USB channel of the pair it plays (13 = USB 13-14). Omitted: a free pair no strip plays. Give it only after the person chose one from needsReturnChoice',
    ),
  name: z
    .string()
    .min(1)
    .describe(
      'The slot\'s name ("Vocal Plate"); an unnamed return channel is named after it (12 characters)',
    ),
  rename: z
    .boolean()
    .optional()
    .describe(
      'send: also rename a return channel the person named (only after they said so). Default: their name stays',
    ),
}
