import { z } from 'zod'

export const STAGE_ITEM_KINDS = [
  'mic',
  'singer',
  'speaker',
  'pulpit',
  'choir',
  'instrument',
  'wedge',
  'main-speaker',
  'camera',
  'other',
] as const

export const stagePositionSchema = z.object({
  type: z.literal('stage-position'),
  widthM: z
    .number()
    .min(1)
    .max(40)
    .default(8)
    .describe('The stage, left to right as the audience sees it'),
  depthM: z
    .number()
    .min(1)
    .max(30)
    .default(5)
    .describe('From the front edge to the back wall'),
  items: z
    .array(
      z.object({
        label: z.string().min(1).max(30),
        kind: z.enum(STAGE_ITEM_KINDS),
        x: z.number().min(0).max(40).describe('Metres from the left edge'),
        y: z
          .number()
          .min(0)
          .max(30)
          .describe('Metres from the front edge (0 = downstage)'),
        facingDeg: z
          .number()
          .min(-180)
          .max(180)
          .optional()
          .describe('Where it faces: 0 the audience, 90 stage right'),
        highlight: z
          .boolean()
          .default(false)
          .describe('The one the question is about'),
      }),
    )
    .max(40)
    .default([]),
  pick: z
    .boolean()
    .default(false)
    .describe('The person taps a spot on the stage: that spot is the answer'),
})
