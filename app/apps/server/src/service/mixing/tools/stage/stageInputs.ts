import { z } from 'zod'

import { MIC_TYPES, POLAR_PATTERNS, SOURCE_KINDS } from '../../stage'

const metres = z.number().finite()

export const vec3Schema = z
  .object({ x: metres, y: metres, z: metres })
  .describe(
    'Position in metres: x across from the front-left corner, y from the front wall, z height',
  )

export const stageInputSchema = z.object({
  channel: z.number().int().min(1).max(32),
})

export const micTypeSchema = z.enum(MIC_TYPES)
export const polarPatternSchema = z.enum(POLAR_PATTERNS)
export const sourceKindSchema = z.enum(SOURCE_KINDS)

export const INPUT =
  'input = the console channel it is plugged into, {channel}: take it from a room_list_inputs row after the user confirms it; null unlinks.'

export const NOTES_FIELD =
  'Free text: placement details, and what was set on its channel (HPF, polarity, delay, gain). It REPLACES the whole text: to add a line, use appendNote instead.'

export const APPEND_NOTE =
  'Adds one dated line ("YYYY-MM-DD: <text>") at the end of the notes, keeping what is there: what a playbook\'s wrap-up writes. Giving both notes and appendNote is an error.'

export const AIM =
  'aimDeg: 0 = toward the back wall, positive = turned right, 180 = toward the front wall; tiltDeg: + up, - down.'
