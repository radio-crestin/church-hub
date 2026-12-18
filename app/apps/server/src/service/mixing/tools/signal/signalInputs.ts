import { z } from 'zod'

import { SIGNAL_KINDS } from '../../signal/testSignal/signalKinds'

export const signalArg = z.object({
  kind: z
    .enum(SIGNAL_KINDS)
    .describe(
      'pink-noise (level, ring-out), sweep (response, alignment), tone (one frequency), voice (a vocal mic), voice-synthetic (un-levelled)',
    ),
  seconds: z
    .number()
    .min(1)
    .max(120)
    .optional()
    .describe('Length (default 10 s; it loops)'),
  hz: z.number().min(20).max(20000).optional().describe('Tone frequency'),
  fromHz: z.number().min(20).max(20000).optional(),
  toHz: z.number().min(20).max(20000).optional(),
})

export const stepArg = z.object({
  label: z
    .string()
    .min(1)
    .max(80)
    .describe('What the user walks to, as the band calls it ("Vocal Iosif")'),
  micId: z
    .string()
    .max(80)
    .optional()
    .describe(
      'Your id for this stage mic, so a mic checked again replaces its result (Church Hub has no room model yet: there is nothing to look it up in)',
    ),
  detail: z
    .string()
    .max(120)
    .optional()
    .describe(
      "Shown under the label, in the user's language (default: the model); never shows the channel",
    ),
  instruction: z
    .string()
    .max(300)
    .optional()
    .describe(
      'Default (in the phone\'s language): hold the phone about 10 cm from the mic, pointing at it, press Play, then tap "I\'m at the mic"',
    ),
  channel: z
    .number()
    .int()
    .min(1)
    .max(40)
    .optional()
    .describe('The mixer channel to listen to'),
  model: z
    .string()
    .max(80)
    .optional()
    .describe(
      'The mic\'s model ("SM58", "Beta 58A", "e835"): mics of one model are compared with each other, and a known model gives the level a phone at its grille should read',
    ),
  profileId: z
    .string()
    .max(80)
    .optional()
    .describe('A mic profile id ("shure-sm58"): the same as model'),
  distanceCm: z
    .number()
    .min(1)
    .max(200)
    .optional()
    .describe(
      'How far from the grille to hold the phone (default 10 cm); keep it the same for every mic',
    ),
})

export const sessionIdArg = z
  .string()
  .regex(/^[0-9a-f]{24}$/)
  .describe('The signal page, from signal_phone_start')
