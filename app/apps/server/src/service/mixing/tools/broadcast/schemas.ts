import { z } from 'zod'

export const atArg = z
  .string()
  .min(1)
  .describe(
    'A channel, group or effects bus of the broadcast mix by name, or "Master" (case-insensitive; broadcast_get lists them)',
  )

export const insertArg = z
  .string()
  .min(1)
  .describe("The insert's id in that chain (broadcast_get lists them)")

export const stageArg = z
  .union([
    z.enum(['input', 'output', 'monitor']),
    z.object({ after: z.number().int().min(1) }),
  ])
  .describe(
    '"input" (before the inserts), { after: n } (after insert n, 1-based), "output" (after the fader), or "monitor" (Master only: what the headphones hear)',
  )

export const paramsArg = z
  .record(z.string(), z.number())
  .describe(
    "Parameter id → value, in the effect's units (broadcast_effects lists them)",
  )

export const gestureArg = z
  .object({ id: z.string().min(1), end: z.boolean() })
  .optional()
  .describe(
    'A drag in the app: each move rewrites the same logged change; `end` when it was released',
  )

const dbArg = (min: number, max: number) => z.number().min(min).max(max)

export const followArg = z
  .enum(['console', 'alwaysOn', 'alwaysOff'])
  .describe(
    '"console": on air while the console has the channel open (its switch, DCAs, mute groups); "alwaysOn"; "alwaysOff"',
  )

const insertShape = z.object({
  id: z.string().min(1),
  effect: z.string().min(1),
  preset: z.string().nullable().default(null),
  params: z.record(z.string(), z.number()).default({}),
  bypass: z.boolean().default(false),
  keyGroup: z.number().int().min(0).nullable().default(null),
})

const busShape = z.object({
  name: z.string().min(1),
  faderDb: dbArg(-90, 24).default(0),
  inserts: z.array(insertShape).default([]),
})

const stripShape = z.object({
  trimDb: dbArg(-40, 40).default(0),
  invert: z.boolean().default(false),
  delayMs: z.number().min(0).max(500).default(0),
  faderDb: dbArg(-90, 24).default(0),
  pan: z.number().min(-1).max(1).default(0),
  group: z.number().int().min(0).default(0),
  sendsDb: z.array(z.number()).length(4).default([-90, -90, -90, -90]),
})

export const profileShape = z.object({
  name: z.string().min(1),
  channels: z
    .array(z.object({ name: z.string().min(1), on: z.boolean() }))
    .default([])
    .describe('Channels this profile switches on or off'),
  inserts: z
    .array(
      z.object({
        at: z.string().min(1),
        insert: z.string().min(1),
        params: z.record(z.string(), z.number()).default({}),
        bypass: z.boolean().optional(),
      }),
    )
    .default([])
    .describe(
      'Insert values this profile sets (never a delay: only the setup changes those)',
    ),
})

export const detectShape = z.object({
  enabled: z.boolean(),
  speech: z.array(z.string()).describe("The preacher's and readers' channels"),
  team: z.array(z.string()).describe("The worship team's vocal channels"),
  room: z.array(z.string()).describe('Room or audience mics'),
  teamDb: z.number(),
  teamMusicDb: z.number(),
  activeDb: z.number(),
  holdS: z.number().min(0),
})

export const rulesShape = z.object({
  scenes: z
    .record(z.string(), z.string())
    .describe('OBS scene → profile (or "auto")'),
  modes: z
    .object({
      speech: z.string().optional(),
      song: z.string().optional(),
      prayer: z.string().optional(),
    })
    .describe('What it hears → profile'),
})

export const outputShape = z.object({
  target: z.enum(['obs', 'relay', 'none']),
  port: z.number().int().min(0).max(65_534),
  bitrateKbps: z.number().int().min(64).max(320),
  backup: z.array(z.number().int().min(1)).max(2),
})

/** The whole setup, as broadcast_get returns it. */
export const broadcastConfigSchema = z.object({
  channels: z.array(
    z.object({
      name: z.string().min(1),
      device: z
        .object({ id: z.string().min(1), name: z.string() })
        .optional()
        .describe(
          "The computer's sound input it comes from (mixer_inputs); absent: the console's USB",
        ),
      source: z
        .number()
        .int()
        .min(1)
        .describe("Which of the card's inputs, 1-based"),
      follow: followArg.default('console'),
      strip: stripShape.prefault({}),
      inserts: z.array(insertShape).default([]),
    }),
  ),
  groups: z.array(busShape).min(1).max(8),
  fx: z.array(busShape).max(4),
  master: busShape,
  targetLufs: z.number().min(-30).max(-6),
  detect: detectShape,
  profiles: z.array(profileShape),
  rules: rulesShape,
  output: outputShape,
})
