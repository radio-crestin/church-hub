import { z } from 'zod'

import { DETECT_DEFAULTS, OFF_DB, STRIP_DEFAULTS } from '../../defaults'

/**
 * AI Mixing's files as it writes them (its broadcast/config.rs and config.rs): every field has a default there, so an
 * older file may lack some. Fields Church Hub has no use for are dropped.
 */

const insert = z.object({
  id: z.string().default(''),
  effect: z.string().default(''),
  preset: z.string().nullable().default(null),
  params: z.record(z.string(), z.number()).default({}),
  bypass: z.boolean().default(false),
  keyGroup: z.number().int().min(0).nullable().default(null),
})

const bus = z.object({
  name: z.string().default(''),
  faderDb: z.number().default(0),
  inserts: z.array(insert).default([]),
})

const strip = z.object({
  trimDb: z.number().default(STRIP_DEFAULTS.trimDb),
  invert: z.boolean().default(STRIP_DEFAULTS.invert),
  delayMs: z.number().default(STRIP_DEFAULTS.delayMs),
  faderDb: z.number().default(STRIP_DEFAULTS.faderDb),
  pan: z.number().default(STRIP_DEFAULTS.pan),
  group: z.number().int().min(0).default(STRIP_DEFAULTS.group),
  sendsDb: z
    .array(z.number())
    .length(4)
    .default([OFF_DB, OFF_DB, OFF_DB, OFF_DB]),
})

const channel = z.object({
  name: z.string().default(''),
  source: z.number().int().min(0).default(1),
  follow: z.enum(['console', 'alwaysOn', 'alwaysOff']).default('console'),
  strip: strip.prefault({}),
  inserts: z.array(insert).default([]),
})

const names = z.array(z.string()).default([])

const detect = z.object({
  enabled: z.boolean().default(DETECT_DEFAULTS.enabled),
  speech: names,
  team: names,
  room: names,
  teamDb: z.number().default(DETECT_DEFAULTS.teamDb),
  teamMusicDb: z.number().default(DETECT_DEFAULTS.teamMusicDb),
  activeDb: z.number().default(DETECT_DEFAULTS.activeDb),
  holdS: z.number().default(DETECT_DEFAULTS.holdS),
})

const profile = z.object({
  name: z.string().default(''),
  channels: z
    .array(
      z.object({
        name: z.string().default(''),
        on: z.boolean().default(false),
      }),
    )
    .default([]),
  inserts: z
    .array(
      z.object({
        at: z.string().default(''),
        insert: z.string().default(''),
        params: z.record(z.string(), z.number()).default({}),
        bypass: z.boolean().nullable().default(null),
      }),
    )
    .default([]),
})

const mix = z.object({
  channels: z.array(channel).default([]),
  groups: z.array(bus).optional(),
  fx: z.array(bus).default([]),
  master: bus.optional(),
  targetLufs: z.number().optional(),
  detect: detect.prefault({}),
  profiles: z.array(profile).default([]),
  rules: z
    .object({
      scenes: z.record(z.string(), z.string()).default({}),
      modes: z.record(z.string(), z.string()).default({}),
    })
    .prefault({}),
  output: z
    .object({ backup: z.array(z.number().int().min(1)).default([1, 2]) })
    .prefault({}),
})

/** broadcast.json: its mix, beside whether it ran and what the detection learned. */
export const aiMixingBroadcastSchema = z.object({ config: mix })

/** audio-engine.json: the card its engine ran on, beside Host FX's chains. */
export const aiMixingEngineSchema = z.object({
  deviceId: z.string().nullable().default(null),
  deviceName: z.string().nullable().default(null),
  sampleRate: z.number().int().positive().default(48_000),
  bufferSize: z.number().int().positive().default(64),
  slots: z.array(z.unknown()),
})

export type AiMixingBroadcast = z.infer<typeof mix>
export type AiMixingInsert = z.infer<typeof insert>
export type AiMixingBus = z.infer<typeof bus>
