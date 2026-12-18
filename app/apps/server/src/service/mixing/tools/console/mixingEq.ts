import { z } from 'zod'

import { mixerArg, reasonArg, stripKeyArg } from './schemas'
import { stripTargetOf } from './stripTargetOf'
import { WRITE_RULES } from './writeRules'
import { defineTool } from '../../mcp/defineTool'
import { writerOf } from '../../mcp/writerOf'
import { setEq } from '../setEq'

export const mixingEqTool = defineTool({
  name: 'mixing_eq',
  description: `A strip's EQ: on, mode, and each band's type, frequency, gain and Q, as one change set. For tone per source, mud, harshness, instruments masking each other, a ringing feedback frequency. Give only what changes. ${WRITE_RULES}`,
  input: z.object({
    target: stripKeyArg,
    on: z.boolean().optional(),
    mode: z
      .string()
      .optional()
      .describe("The EQ's mode as the console names it"),
    bands: z
      .array(
        z.object({
          band: z
            .number()
            .int()
            .min(1)
            .max(6)
            .describe('1-based: 4 bands on a channel, 6 on a bus or the main'),
          type: z
            .string()
            .optional()
            .describe('LCut, LShv, PEQ, VEQ, HShv or HCut'),
          f: z.number().optional().describe('Frequency, Hz'),
          g: z.number().optional().describe('Gain, dB'),
          q: z.number().optional().describe('Q (width)'),
        }),
      )
      .optional(),
    reason: reasonArg,
    mixer: mixerArg,
  }),
  permission: 'mixing.control',
  run: ({ reason, mixer, target, ...eq }, caller) =>
    setEq(
      { ...eq, target: stripTargetOf(target) },
      writerOf(caller, reason ?? null, mixer),
    ),
})
