import { z } from 'zod'

import {
  LOUDNESS,
  MIC_DISTANCES,
  MONITOR_KINDS,
  PERFORMER_ROLES,
  VOICE_PROBLEMS,
  VOICE_TYPES,
} from '../../performers'

const clearable = <T extends z.ZodType>(schema: T) =>
  schema.nullable().optional()
const text = z.string().max(5000).trim()

export const roomIdField = z
  .string()
  .max(200)
  .min(1)
  .optional()
  .describe('The room (default and only one for now: "main")')

/** A band's song: its band-song id ("song-12", "intro-jam") or its Church Hub song id (12). */
export const bandSongRef = z
  .union([z.number().int().positive(), z.string().max(200).min(1)])
  .describe(
    "One of bandId's songs: its id from band_get, or its Church Hub song id",
  )

export const voiceSchema = z.object({
  type: clearable(z.enum(VOICE_TYPES)).describe(
    'Range: bass, baritone, tenor, alto, mezzo-soprano, soprano; spoken for a preacher or an MC',
  ),
  level: clearable(z.enum(LOUDNESS)).describe(
    'How loud they usually sing into the mic',
  ),
  problems: clearable(z.array(z.enum(VOICE_PROBLEMS)).max(100)).describe(
    'What to watch for in this voice',
  ),
  problemNotes: clearable(text).describe(
    'In words: "3k gets harsh when she pushes the chorus"',
  ),
  micDistance: clearable(z.enum(MIC_DISTANCES)),
  movesAround: clearable(z.boolean()).describe(
    'Walks around or turns away from the mic',
  ),
  techniqueNotes: clearable(text).describe(
    '"cups the mic", "pulls it away on the high notes"',
  ),
})

export const monitorSchema = z.object({
  kind: clearable(z.enum(MONITOR_KINDS)),
  bus: clearable(z.number().int().min(1).max(16)).describe(
    'The bus their wedge or in-ear transmitter is on',
  ),
  wants: clearable(text).describe(
    'What they want to hear: "own voice loud, keys, a little kick, no guitar"',
  ),
})

export const targetSchema = z.object({
  genre: clearable(text),
  references: clearable(z.array(z.string().max(200).min(1)).max(100)).describe(
    'Recordings that sound the way it should',
  ),
  vocalPlace: clearable(text).describe(
    'Where the vocal sits: "on top, dry and upfront", "inside the band"',
  ),
  leadVsBacking: clearable(text).describe(
    '"lead 4-6 dB over the backing", "backing as loud as the lead in choruses"',
  ),
  notes: clearable(text),
})

export const performerInputSchema = z.object({
  id: z.string().max(200).min(1).optional().describe('The performer to change'),
  name: text
    .min(1)
    .optional()
    .describe("A new performer's name, or a new name"),
  role: z.enum(PERFORMER_ROLES).optional(),
  userId: clearable(z.number().int().positive()).describe(
    'The Church Hub user this performer is (optional); null unlinks',
  ),
  voice: voiceSchema.optional(),
  monitor: monitorSchema.optional(),
  bandIds: z
    .array(z.string().max(200).min(1))
    .max(100)
    .optional()
    .describe('Every band they sing or play in (replaces the list)'),
  notes: clearable(text),
})

export const noteLimitField = z
  .number()
  .int()
  .min(1)
  .max(500)
  .optional()
  .describe('How many of the newest sound notes (default 30)')
