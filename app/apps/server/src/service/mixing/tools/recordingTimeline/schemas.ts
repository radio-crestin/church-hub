import { z } from 'zod'

export const recordingIdArg = z
  .string()
  .describe('Recording id (recording_list)')

export const momentArg = z
  .union([z.number().min(0), z.enum(['start', 'end'])])
  .describe(
    'Ms from the recording\'s start (pauses left out, as in its audio), or "start" / "end"',
  )

export const stripsArg = z
  .array(z.string())
  .optional()
  .describe(
    'Only these strips, by key: "channel:5", "bus:1", "dca:1", "fx:1", "headamp:4", "main"',
  )

export const categoriesArg = z
  .array(z.string())
  .optional()
  .describe(
    'Only these sections: "eq", "dynamics", "gate", "mix", "sends", "input", "config"…',
  )
