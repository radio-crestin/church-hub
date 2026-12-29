import { XAIR_EQ_MODES, XAIR_GEQ_BANDS } from '@church-hub/mixer-osc'
import { z } from 'zod'

import { mixerArg, modelParamsArg, reasonArg, stripKeyArg } from './schemas'
import { stripTargetOf } from './stripTargetOf'
import { WRITE_RULES } from './writeRules'
import { defineTool } from '../../mcp/defineTool'
import { writerOf } from '../../mcp/writerOf'
import { setEq } from '../setEq'

export const mixingEqTool = defineTool({
  name: 'mixing_eq',
  description: `A strip's EQ: on, mode, and each band's type, frequency, gain and Q, or on an X Air bus or main its graphic EQ's bands, as one change set. For tone per source, mud, harshness, instruments masking each other, a ringing feedback frequency. Give only what changes. ${WRITE_RULES}`,
  input: z.object({
    target: stripKeyArg,
    on: z.boolean().optional(),
    mode: z
      .string()
      .optional()
      .describe(
        `The EQ's mode as the console names it; an X Air bus or the main: ${XAIR_EQ_MODES.join(', ')} (parametric, graphic, TrueEQ graphic); a WING: an EQ model (STD, SOUL, PULSAR…)`,
      ),
    params: modelParamsArg.describe(
      'WING: the parameters of an EQ model other than STD, by number (1-based) as osc_list_parameters names them (section "ch/01/eq/par"); load the model first, or in the same call with `mode`',
    ),
    geq: z
      .partialRecord(
        z.enum(XAIR_GEQ_BANDS as [string, ...string[]]),
        z.number(),
      )
      .optional()
      .describe(
        'X Air bus or main graphic EQ (mode GEQ or TEQ): band → gain in dB (-15 to 15), e.g. { "250": -3, "3k15": 2 }',
      ),
    bands: z
      .array(
        z.object({
          band: z
            .number()
            .int()
            .min(1)
            .max(8)
            .describe(
              '1-based: 4 bands on a channel, 6 on a bus or the main; a WING: 6 on a channel (1 low, 6 high), 8 on a bus, main or matrix',
            ),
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
