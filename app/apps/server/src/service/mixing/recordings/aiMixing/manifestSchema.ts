import { z } from 'zod'

const date = z.string().refine((at) => !Number.isNaN(Date.parse(at)))
const value = z.union([z.string(), z.number()])

const track = z.object({
  index: z.number().int().min(1),
  input: z.string().catch(''),
  channels: z.array(z.number().int()).optional().catch(undefined),
  channel: z.number().int().min(1).optional().catch(undefined),
  name: z.string().catch(''),
  file: z.string(),
  link: z
    .object({
      kind: z.enum(['mic', 'source']),
      name: z.string(),
      detail: z.string().optional(),
    })
    .optional()
    .catch(undefined),
})

/**
 * AI Mixing's recording.json (its recording-store.ts). Older versions lack some fields, and what is damaged is left
 * out rather than losing the recording: only its tracks' files matter.
 */
export const manifestSchema = z.object({
  id: z.string().catch(''),
  name: z.string().catch(''),
  createdAt: date.optional().catch(undefined),
  startedAt: date.optional().catch(undefined),
  updatedAt: date.optional().catch(undefined),
  status: z
    .enum(['recording', 'importing', 'done', 'interrupted'])
    .catch('done'),
  device: z
    .object({ name: z.string().catch(''), mixerType: z.string().catch('') })
    .catch({ name: '', mixerType: '' }),
  room: z.object({ name: z.string() }).nullable().catch(null),
  audioInterface: z.string().catch(''),
  tracks: z.array(track.nullable().catch(null)).catch([]),
  missing: z
    .object({
      inputs: z.array(z.number()),
      labels: z.string(),
      why: z.string(),
    })
    .optional()
    .catch(undefined),
  routing: z
    .object({
      before: z
        .object({
          kind: z.enum(['x32', 'xair']),
          readAt: z.string(),
          values: z.record(z.string(), value),
        })
        .nullable()
        .catch(null),
      changed: z
        .array(
          z.object({
            address: z.string(),
            value,
            from: value.nullish(),
            purpose: z.string().catch(''),
          }),
        )
        .catch([]),
    })
    .catch({ before: null, changed: [] }),
  listen: z
    .object({
      target: z.object({
        kind: z.string(),
        number: z.number().optional(),
        label: z.string(),
        soloSwitch: z.number(),
      }),
      soloSettings: z.array(z.string()).catch([]),
      loop: z.object({
        channels: z.array(z.number()),
        usbSends: z.array(z.number()),
        offsetDb: z.number().optional(),
      }),
    })
    .optional()
    .catch(undefined),
  channelNames: z.record(z.string(), z.string()).catch({}),
  pausedMs: z.number().min(0).catch(0),
  /** The process recording or importing it. */
  pid: z.number().optional().catch(undefined),
  error: z.string().optional().catch(undefined),
})

export type AiMixingManifest = Omit<
  z.infer<typeof manifestSchema>,
  'tracks'
> & { tracks: z.infer<typeof track>[] }

/** AI Mixing's notes.json: a list of these. */
export const noteSchema = z.object({
  text: z.string().min(1),
  track: z.number().int().optional().catch(undefined),
  atMs: z.number().min(0).optional().catch(undefined),
  by: z.enum(['user', 'agent', 'auto']).catch('user'),
  pausedForMs: z.number().min(0).optional().catch(undefined),
  createdAt: date.optional().catch(undefined),
  updatedAt: date.optional().catch(undefined),
})

export type AiMixingNote = z.infer<typeof noteSchema>
