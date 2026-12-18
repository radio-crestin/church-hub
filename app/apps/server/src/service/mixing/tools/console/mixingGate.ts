import { z } from 'zod'

import {
  mixerArg,
  reasonArg,
  sideChainFilterSchema,
  stripKeyArg,
} from './schemas'
import { stripTargetOf } from './stripTargetOf'
import { WRITE_RULES } from './writeRules'
import { defineTool } from '../../mcp/defineTool'
import { writerOf } from '../../mcp/writerOf'
import { setGate } from '../setGate'

export const mixingGateTool = defineTool({
  name: 'mixing_gate',
  description: `A channel's gate, expander or ducker, as one change set: threshold, range, attack, hold, release and the key filter. For drum bleed, amp hiss, noise between phrases, or ducking music under speech. Give only what changes. ${WRITE_RULES}`,
  input: z.object({
    target: stripKeyArg,
    on: z.boolean().optional(),
    mode: z.string().optional().describe('EXP2, EXP3, EXP4, GATE or DUCK'),
    thr: z.number().optional().describe('Threshold, dB'),
    range: z.number().optional().describe('dB'),
    attack: z.number().optional().describe('ms'),
    hold: z.number().optional().describe('ms'),
    release: z.number().optional().describe('ms'),
    keysrc: z
      .union([z.number(), z.string()])
      .optional()
      .describe(
        'The key source, as the console numbers or names it (ducking music under speech)',
      ),
    filter: sideChainFilterSchema.describe('The key filter'),
    reason: reasonArg,
    mixer: mixerArg,
  }),
  permission: 'mixing.control',
  run: ({ reason, mixer, target, ...gate }, caller) =>
    setGate(
      { ...gate, target: stripTargetOf(target) },
      writerOf(caller, reason ?? null, mixer),
    ),
})
