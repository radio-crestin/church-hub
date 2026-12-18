import { z } from 'zod'

import { MONITOR_KINDS, PERFORMER_ROLES } from '../../performers'

const INPUT_ROLES = [
  'kick',
  'snare',
  'tom',
  'hihat',
  'overhead',
  'drum-room',
  'percussion',
  'bass',
  'electric-guitar',
  'acoustic-guitar',
  'keys',
  'piano',
  'playback',
  'click',
  'lead-vocal',
  'backing-vocal',
  'speech',
  'other',
] as const

export const setupIdField = z
  .string()
  .max(200)
  .min(1)
  .describe('The setup console_setup_plan returned (setupId)')

export const inputSchema = z.object({
  name: z
    .string()
    .max(200)
    .trim()
    .min(1)
    .describe(
      'Channel name, e.g. "Kick", "OH L", "Vox Ana", "Amvon"; a pair ending in L/R becomes a linked stereo pair',
    ),
  channel: z.number().int().min(1).describe('The channel it arrives on now'),
  role: z
    .enum(INPUT_ROLES)
    .optional()
    .describe('What it is; guessed from the name when left out'),
  performer: z
    .string()
    .max(200)
    .trim()
    .min(1)
    .optional()
    .describe('Who plays or sings on it: their monitor mix gets more of it'),
  stagePan: z
    .number()
    .min(-100)
    .max(100)
    .optional()
    .describe('Where it stands, audience view: -100 left … +100 right'),
  micId: z
    .string()
    .max(200)
    .min(1)
    .optional()
    .describe('The stage mic on it: its channel follows when the input moves'),
  sourceId: z
    .string()
    .max(200)
    .min(1)
    .optional()
    .describe("The stage's DI'd source on it"),
})

export const performerSchema = z.object({
  name: z.string().max(200).trim().min(1),
  role: z
    .enum(PERFORMER_ROLES)
    .optional()
    .describe(
      'Their role in the performer book; from the vocal role of the channel they sing on when left out',
    ),
  monitor: z
    .enum(MONITOR_KINDS)
    .describe('iem = a stereo in-ear mix on two linked buses'),
  bus: z
    .number()
    .int()
    .min(1)
    .optional()
    .describe(
      'A bus already wired to their wedge or in-ear transmitter: kept, with its name',
    ),
  keepSends: z
    .boolean()
    .optional()
    .describe(
      'With bus: keep the mix they hear now (default true); false makes a new mix there',
    ),
  hears: z
    .array(z.string().max(200))
    .max(100)
    .optional()
    .describe(
      'Others sharing this mix (one wedge for several singers): their channels get the "own" level too',
    ),
})
