import { z } from 'zod'

import { mixerArg, reasonArg } from './schemas'
import { WRITE_RULES } from './writeRules'
import { defineTool } from '../../mcp/defineTool'
import { writerOf } from '../../mcp/writerOf'
import { setInput } from '../setInput'

export const mixingInputTool = defineTool({
  name: 'mixing_input',
  description: `A channel's gain staging and input, as one change set: preamp gain and phantom power (of the input the channel takes), digital trim, polarity, high-pass filter and time alignment. For setting up inputs, levels too hot or too low, noise, thin or boomy sources. Ask the user before switching phantom power on: it can damage a ribbon mic. ${WRITE_RULES}`,
  input: z.object({
    channel: z.number().int().min(1),
    gain: z.number().optional().describe("The preamp's gain, dB"),
    phantom: z.boolean().optional().describe('+48 V phantom power'),
    trim: z.number().optional().describe('Digital trim, dB (X32, WING)'),
    invert: z.boolean().optional().describe('Polarity'),
    hpf: z
      .object({
        on: z.boolean().optional(),
        f: z.number().optional().describe('Hz'),
        slope: z.string().optional().describe('As the console names it'),
      })
      .optional()
      .describe('High-pass filter'),
    delay: z
      .object({
        on: z.boolean().optional(),
        time: z.number().optional().describe('ms'),
      })
      .optional()
      .describe('Time alignment'),
    reason: reasonArg,
    mixer: mixerArg,
  }),
  permission: 'mixing.control',
  run: ({ reason, mixer, ...input }, caller) =>
    setInput(input, writerOf(caller, reason ?? null, mixer)),
})
