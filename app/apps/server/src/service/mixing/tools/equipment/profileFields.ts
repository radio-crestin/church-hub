import { z } from 'zod'

import { POLAR_PATTERNS } from '../../equipment'

const range = z.object({ minHz: z.number(), maxHz: z.number() })

export const polarPatternField = z.enum(POLAR_PATTERNS)

/** Every profile's fields. */
export const commonFields = {
  kind: z
    .enum(['mic', 'speaker'])
    .describe(
      'mic = any microphone (a measurement mic, or a vocal or instrument mic on stage); speaker = any loudspeaker (PA top, sub, stage or studio monitor)',
    ),
  name: z
    .string()
    .max(200)
    .min(1)
    .describe(
      'The model as people say it, e.g. "Behringer ECM8000" or "Behringer B215D". The profile id is its slug (a built-in model keeps its own id).',
    ),
  manufacturer: z.string().max(200).optional(),
  model: z.string().max(200).optional(),
  specSources: z
    .array(z.string().max(200))
    .max(100)
    .optional()
    .describe('Datasheet URLs or document names the values came from'),
  notes: z
    .string()
    .max(5000)
    .optional()
    .describe(
      'Anything else worth knowing; say which values the datasheet does not give',
    ),
  maxSplDb: z
    .number()
    .optional()
    .describe(
      'mic: the max SPL it handles; speaker: the max SPL it produces (at 1 m)',
    ),
  impedanceOhms: z
    .number()
    .optional()
    .describe('mic output impedance, or the impedance of a passive speaker'),
}

const responsePoints = z
  .array(z.tuple([z.number().positive(), z.number()]))
  .max(1000)
  .min(8)

/** A mic's datasheet fields. */
export const micFields = {
  purpose: z
    .enum(['measurement', 'stage'])
    .optional()
    .describe(
      'mic: measurement = room measurement mic (the default); stage = vocal or instrument mic',
    ),
  micType: z
    .enum(['dynamic', 'condenser', 'ribbon', 'boundary'])
    .optional()
    .describe('mic'),
  diaphragm: z
    .enum(['small', 'large'])
    .optional()
    .describe('mic: condensers, small (pencil) or large (1 inch or more)'),
  capsule: z
    .string()
    .max(5000)
    .optional()
    .describe('mic: e.g. "moving coil", "electret condenser", "MEMS"'),
  pattern: z
    .string()
    .max(5000)
    .optional()
    .describe(
      'mic: the polar pattern as the datasheet words it; measurement mics are "omnidirectional"',
    ),
  polarPatterns: z
    .array(polarPatternField)
    .max(100)
    .optional()
    .describe(
      'mic: its patterns, the main one first (several for a multi-pattern condenser)',
    ),
  rejection: z
    .object({
      nullsDeg: z.array(z.number().min(0).max(180)).max(100),
      note: z.string().max(5000).optional(),
    })
    .optional()
    .describe(
      'mic: the angles of most rejection off axis (one side), only as the datasheet states or its polar plot shows',
    ),
  frequencyResponse: z
    .object({
      points: responsePoints,
      source: z.string().max(5000).min(3),
      note: z.string().max(5000).optional(),
    })
    .optional()
    .describe(
      'mic: [Hz, dB] read off the datasheet chart or a published measurement (never estimated); source = URL and page',
    ),
  presencePeak: z
    .object({ hz: z.number(), db: z.number() })
    .optional()
    .describe('mic'),
  lowEnd: z
    .string()
    .max(5000)
    .optional()
    .describe('mic: bass roll-off, low-cut switch, proximity effect'),
  switches: z
    .array(z.string().max(200))
    .max(100)
    .optional()
    .describe('mic: pads, low-cut, contour'),
  typicalUses: z
    .array(z.string().max(200))
    .max(100)
    .optional()
    .describe('mic: what the maker suggests it for'),
  connection: z
    .enum(['xlr', 'usb'])
    .optional()
    .describe(
      'mic: xlr = needs a preamp (a mixer input or an audio interface); usb = the mic is its own audio interface',
    ),
  frequencyRange: range.optional().describe('mic: frequency range'),
  sensitivity: z
    .string()
    .max(5000)
    .optional()
    .describe('mic: as the datasheet states it, e.g. "-60 dB re 1 V/µbar"'),
  sensitivityDbvPerPa: z
    .number()
    .optional()
    .describe('mic: the sensitivity in dBV/Pa'),
  phantomPower: z
    .object({
      required: z.boolean(),
      minVolts: z.number().optional(),
      maxVolts: z.number().optional(),
    })
    .optional()
    .describe('mic'),
  selfNoiseDbA: z.number().optional().describe('mic'),
  responseDeviations: z
    .string()
    .max(5000)
    .optional()
    .describe('mic: known deviations from flat and how much units vary'),
  levelReference: z
    .object({
      dbfsAt94DbSpl: z
        .number()
        .describe('The capture level (dBFS) of a 94 dB SPL tone at the mic'),
      gainDb: z
        .number()
        .optional()
        .describe(
          'The preamp gain when it was taken; it holds only at that gain',
        ),
      note: z.string().max(5000).optional(),
    })
    .optional()
    .describe(
      'mic: from a 94 dB calibrator or an SPL meter; makes measured levels absolute (dB SPL)',
    ),
}

/** A speaker's datasheet fields. */
export const speakerFields = {
  amplification: z.enum(['active', 'passive']).optional().describe('speaker'),
  category: z
    .enum([
      'full-range',
      'subwoofer',
      'stage-monitor',
      'studio-monitor',
      'column',
      'line-array',
      'other',
    ])
    .optional()
    .describe('speaker'),
  drivers: z
    .array(
      z.object({
        role: z.enum([
          'woofer',
          'midrange',
          'tweeter',
          'compression-driver',
          'subwoofer',
          'full-range',
          'other',
        ]),
        sizeInches: z.number().optional(),
        description: z.string().max(5000).optional(),
      }),
    )
    .max(100)
    .optional()
    .describe(
      'speaker: e.g. [{role:"woofer",sizeInches:15},{role:"compression-driver",sizeInches:1.35}]',
    ),
  frequencyRange3Db: range.optional().describe('speaker: ±3 dB limits'),
  frequencyRange10Db: range.optional().describe('speaker: −10 dB limits'),
  frequencyRangeStated: z
    .string()
    .max(5000)
    .optional()
    .describe(
      'speaker: the range as stated when no tolerance is given, e.g. "65 Hz - 20 kHz"',
    ),
  maxSplNote: z
    .string()
    .max(5000)
    .optional()
    .describe('speaker: how max SPL is specified, e.g. "peak @ 1 m"'),
  amplifierPower: z
    .string()
    .max(5000)
    .optional()
    .describe(
      'speaker (active): as stated, e.g. "345 W RMS / 550 W peak, bi-amped"',
    ),
  powerHandlingW: z
    .number()
    .optional()
    .describe('speaker (passive): continuous power handling'),
  sensitivityDb: z
    .number()
    .optional()
    .describe('speaker (passive): dB SPL at 1 W / 1 m'),
  dispersion: z
    .object({
      horizontalDeg: z.number(),
      verticalDeg: z.number(),
      rotatableHorn: z.boolean().optional(),
    })
    .optional()
    .describe('speaker: coverage angles H x V'),
  crossover: z
    .object({
      frequenciesHz: z.array(z.number()).max(100),
      note: z.string().max(5000).optional(),
    })
    .optional()
    .describe(
      'speaker: its internal crossover(s); for a sub, its low-pass and the high-pass it gives the tops',
    ),
  dspControls: z
    .array(z.string().max(200))
    .max(100)
    .optional()
    .describe(
      'speaker: built-in switches and DSP, e.g. "low-cut 100 Hz", "contour EQ", "limiter"',
    ),
  weightKg: z.number().optional().describe('speaker'),
  dimensionsMm: z.string().max(200).optional().describe('speaker'),
  mounting: z
    .string()
    .max(5000)
    .optional()
    .describe(
      'speaker: e.g. "35 mm pole socket, fly points", "wedge angle 45°"',
    ),
  recommendedPlacement: z
    .string()
    .max(5000)
    .optional()
    .describe(
      'speaker: what the manual recommends (distance to walls, height, angles)',
    ),
}

/** Where an imported file comes from: a path or URL, or pasted text. */
export const fileFields = {
  source: z
    .string()
    .max(5000)
    .min(1)
    .optional()
    .describe(
      'The https URL of the file, or the full path of a file on this computer the person picked (an agent on this computer or an administrator only; never a network share)',
    ),
  text: z
    .string()
    .max(8 * 1024 * 1024)
    .optional()
    .describe(
      "The file's contents pasted as text (2 MB at most), instead of source",
    ),
  fileName: z
    .string()
    .max(200)
    .optional()
    .describe(
      'With text: the file name, whose extension picks the reader (.txt, .cal, .frd, .csv, .rtf)',
    ),
  remove: z.boolean().optional(),
}
