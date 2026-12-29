import { z } from 'zod'

import {
  mixerArg,
  modelParamsArg,
  reasonArg,
  sideChainFilterSchema,
  stripKeyArg,
} from './schemas'
import { stripTargetOf } from './stripTargetOf'
import { WRITE_RULES } from './writeRules'
import { defineTool } from '../../mcp/defineTool'
import { writerOf } from '../../mcp/writerOf'
import { setDynamics } from '../setDynamics'

export const mixingCompressorTool = defineTool({
  name: 'mixing_compressor',
  description: `A strip's compressor (dynamics), as one change set: ratio, threshold, attack and release per source, parallel compression (mix), the side-chain filter (de-essing). For an uneven, peaky or sibilant source, or one lacking punch or sustain. Give only what changes. ${WRITE_RULES}`,
  input: z.object({
    target: stripKeyArg,
    on: z.boolean().optional(),
    mode: z
      .string()
      .optional()
      .describe('COMP or EXP; a WING: a model (COMP, 76LA, LA, SBUS…)'),
    params: modelParamsArg.describe(
      'WING: the parameters of a loaded model that has no thr, ratio… of the names above, by number (1-based) as osc_list_parameters names them (section "ch/01/dyn/par"); load the model first, or in the same call with `mode`',
    ),
    det: z.string().optional().describe('Detector: PEAK or RMS'),
    env: z.string().optional().describe('Envelope: LIN or LOG'),
    thr: z.number().optional().describe('Threshold, dB'),
    ratio: z
      .string()
      .optional()
      .describe(
        'As the console names it: 1.1, 1.5, 2.0, 3.0, 4.0, 7.0, 10, 20, 100 (a WING spells some otherwise: osc_list_parameters)',
      ),
    knee: z.number().optional(),
    mgain: z.number().optional().describe('Make-up gain, dB'),
    attack: z.number().optional().describe('ms'),
    hold: z.number().optional().describe('ms'),
    release: z.number().optional().describe('ms'),
    mix: z
      .number()
      .optional()
      .describe('Parallel compression: the dry/wet mix, %'),
    auto: z.boolean().optional().describe('Automatic attack and release'),
    keysrc: z
      .union([z.number(), z.string()])
      .optional()
      .describe(
        'The key source, as the console numbers or names it (side-chain from another channel); routing, so it needs mixing.setup',
      ),
    filter: sideChainFilterSchema.describe(
      'The side-chain filter (de-essing: a high band)',
    ),
    reason: reasonArg,
    mixer: mixerArg,
  }),
  permission: 'mixing.control',
  run: ({ reason, mixer, target, ...dynamics }, caller) =>
    setDynamics(
      { ...dynamics, target: stripTargetOf(target) },
      writerOf(caller, reason ?? null, mixer),
    ),
})
