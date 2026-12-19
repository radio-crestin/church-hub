import { z } from 'zod'

import { stripKeySchema } from './stripKey'

/** One knob: a value on its range, and where it was. */
const knobValueSchema = z.object({
  label: z.string().min(1).max(30).optional().describe('"Threshold"'),
  param: z
    .string()
    .min(1)
    .max(40)
    .optional()
    .describe(
      'With `of`: the parameter, as the console names it ("dyn/thr", "preamp/trim", "eq/2/f")',
    ),
  value: z.number().optional().describe('The value it shows (the new one)'),
  before: z
    .number()
    .optional()
    .describe('Where it was: drawn as an arc to the new value'),
  min: z.number().optional(),
  max: z.number().optional(),
  unit: z.string().max(10).optional().describe('"dB", "Hz", "ms", "%"'),
  scale: z
    .enum(['linear', 'log', 'fader'])
    .default('linear')
    .describe('log for frequencies and times; fader for a fader level'),
})

export const knobSchema = z
  .object({
    type: z.literal('knob'),
    label: z.string().max(60).optional().describe('"Ch 3 · compressor"'),
    knobs: z.array(knobValueSchema).min(1).max(12),
    of: stripKeySchema.optional(),
  })
  .refine(
    (ui) =>
      ui.knobs.every((knob) =>
        ui.of
          ? knob.param !== undefined
          : knob.label !== undefined &&
            knob.value !== undefined &&
            knob.min !== undefined &&
            knob.max !== undefined &&
            knob.min < knob.max,
      ),
    {
      message:
        'Each knob needs its param with `of`, or else its label, value, min and max (min < max)',
    },
  )
