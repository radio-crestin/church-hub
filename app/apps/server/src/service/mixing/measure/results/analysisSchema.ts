import { z } from 'zod'

import { planTextSchema } from '../../planText/planTextSchema'

const peqBand = z.object({
  type: z.enum(['PEQ', 'LShv', 'HShv']),
  freqHz: z.number(),
  gainDb: z.number(),
  q: z.number(),
  reason: z.string().optional(),
  reasonText: planTextSchema.optional(),
})

const speaker = z.object({
  name: z.string().optional(),
  role: z.string().nullish(),
  average: z
    .object({ freqs: z.array(z.number()), magnitudeDb: z.array(z.number()) })
    .optional(),
  eq: z.object({ targetDb: z.array(z.number()).optional() }).optional(),
  suggestions: z
    .object({
      peq: z.array(peqBand).optional(),
      delayMs: z.number().optional(),
      invertPolarity: z.boolean().optional(),
      gainDb: z.number().optional(),
    })
    .optional(),
})

/**
 * The part of results.json (as room-acoustics' analysis writes it) that the
 * Rooms view shows: each speaker's averaged response, its target and the
 * suggested corrections, the room's measured modes and RT60, the alignment.
 * Unknown fields are dropped; a malformed file fails here.
 */
export const analysisSchema = z.object({
  speakers: z.record(z.string(), speaker),
  room: z
    .object({
      measuredModes: z
        .array(
          z.object({
            type: z.enum(['peak', 'dip']),
            freqHz: z.number(),
            gainDb: z.number(),
            nearestMode: z.object({ label: z.string() }).nullish(),
          }),
        )
        .optional(),
      rt60: z
        .object({
          bands: z.record(z.string(), z.number().nullable()),
          mid: z.number().nullish(),
          targetMid: z.number().nullish(),
        })
        .nullish(),
    })
    .optional(),
  alignment: z
    .object({
      referenceSpeakerId: z.string().nullish(),
      delays: z.record(z.string(), z.number()).optional(),
      reliable: z.boolean().optional(),
      unreliableBecause: z.array(z.string()).optional(),
      unreliableTexts: z.array(planTextSchema).optional(),
    })
    .nullish(),
})
