import { z } from 'zod'

import { mixerArg, modelParamsArg, reasonArg, stripKeyArg } from './schemas'
import { stripTargetOf } from './stripTargetOf'
import { WRITE_RULES } from './writeRules'
import { defineTool } from '../../mcp/defineTool'
import { writerOf } from '../../mcp/writerOf'
import { setFx } from '../setFx'

export const mixingFxTool = defineTool({
  name: 'mixing_fx',
  description: `An effect in the console's rack (reverb, delay, modulation: its type and parameters), and a strip's insert, as one change set. For space and depth, a mix too dry or too washy, or setting up the rack; send to an effect with mixing_sends and set its return with mixing_channels. ${WRITE_RULES}`,
  input: z.object({
    number: z
      .number()
      .int()
      .min(1)
      .max(16)
      .optional()
      .describe('The rack slot: X32 1-8, X Air 1-4, WING 1-16'),
    type: z
      .string()
      .optional()
      .describe('The effect, as the console names it (HALL, PLAT, DLY…)'),
    params: modelParamsArg.describe(
      'Its parameters by number (1-based), on the console\'s scale: { "1": 40, "2": 2.5 } (osc_list_parameters section "fx/1/par"); an X Air or WING choice also by its word, as the effect names it: { "3": "1/4", "7": "ON" }',
    ),
    insert: z
      .object({
        target: stripKeyArg,
        on: z.boolean().optional(),
        sel: z
          .string()
          .optional()
          .describe(
            'Which slot, as the console names it (a WING: FX1-FX16, NONE)',
          ),
        pos: z
          .string()
          .optional()
          .describe(
            'Before or after the EQ: PRE or POST; a WING strip has two inserts, before (PRE) and after (POST) the fader, and this says which',
          ),
      })
      .optional()
      .describe("A strip's insert"),
    reason: reasonArg,
    mixer: mixerArg,
  }),
  permission: 'mixing.control',
  run: ({ reason, mixer, insert, ...fx }, caller) =>
    setFx(
      {
        ...fx,
        insert: insert && { ...insert, target: stripTargetOf(insert.target) },
      },
      writerOf(caller, reason ?? null, mixer),
    ),
})
