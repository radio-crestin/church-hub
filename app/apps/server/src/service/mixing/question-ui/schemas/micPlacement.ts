import { z } from 'zod'

/** What a mic is placed on: the diagram draws its shape and usual height. */
export const MIC_SOURCES = [
  'vocal',
  'speech',
  'pulpit',
  'choir',
  'acoustic-guitar',
  'guitar-cab',
  'bass-cab',
  'kick',
  'snare',
  'tom',
  'hi-hat',
  'overheads',
  'piano',
  'organ',
  'keyboard-amp',
  'strings',
  'brass',
  'woodwind',
] as const

export const MIC_TYPES = [
  'dynamic',
  'small-condenser',
  'large-condenser',
  'ribbon',
  'lavalier',
  'headset',
  'boundary',
  'shotgun',
] as const

export const POLAR_PATTERNS = [
  'cardioid',
  'supercardioid',
  'hypercardioid',
  'omni',
  'figure-8',
  'shotgun',
] as const

export const micPlacementSchema = z.object({
  type: z.literal('mic-placement'),
  source: z.enum(MIC_SOURCES).describe('What the mic picks up'),
  label: z
    .string()
    .max(60)
    .optional()
    .describe('Whose or which one: "Pastor\'s lectern", "Choir left"'),
  mic: z.object({
    model: z.string().max(60).optional().describe('"Shure SM58"'),
    type: z.enum(MIC_TYPES),
    pattern: z.enum(POLAR_PATTERNS),
  }),
  distanceCm: z
    .number()
    .min(0)
    .max(600)
    .describe('From the capsule to the source, in cm'),
  offAxisDeg: z
    .number()
    .min(-90)
    .max(90)
    .default(0)
    .describe(
      "Seen from above, the angle between the mic's axis and the line to the source: 0 points straight at it; positive turns it to the right",
    ),
  offsetCm: z
    .number()
    .min(-200)
    .max(200)
    .default(0)
    .describe(
      "Seen from above, how far the mic sits to the side of the source's centre (a cab's cone edge): positive to the right",
    ),
  heightCm: z
    .number()
    .min(0)
    .max(400)
    .optional()
    .describe(
      "The capsule's height above the floor; default: level with the source",
    ),
  sourceHeightCm: z
    .number()
    .min(0)
    .max(400)
    .optional()
    .describe(
      "The source's height above the floor (a mouth, a cone); default: the usual one for the source",
    ),
  tiltDeg: z
    .number()
    .min(-90)
    .max(90)
    .default(0)
    .describe(
      'Seen from the side, the tilt of the mic: 0 level, positive up, negative down',
    ),
  aimAt: z
    .string()
    .max(80)
    .optional()
    .describe('Where it points, in words: "where the neck meets the body"'),
  note: z.string().max(200).optional().describe('One line on why'),
})
