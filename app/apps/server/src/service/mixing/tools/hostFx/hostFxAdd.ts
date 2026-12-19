import { z } from 'zod'

import { effectArg, effectSlotIdArg, presetArg } from './effectSchemas'
import { addEffect, MAX_CHAIN } from '../../hostfx/chain/addEffect'
import { defineTool } from '../../mcp/defineTool'
import { writerOf } from '../../mcp/writerOf'

export const hostFxAddTool = defineTool({
  name: 'host_fx_add',
  description:
    `Add an effect to a Host FX slot's chain (up to ${MAX_CHAIN}, in signal order): at the end, or at position. The slot must ` +
    'be routed first (host_fx_routing_apply); the engine runs the slot while its chain has effects. A built-in effect starts ' +
    'on its preset (else its defaults). An installed plug-in as the effect: it waits (up to 20 s) and says whether the plug-in ' +
    "runs or failed, then loads the preset. Saved with the slot. Returns the new effect's id in the chain (effectId) the slot and `mixer`: the virtual mixer, where the change is logged (osc_undo_change undoes it).",
  input: z.object({
    slotId: effectSlotIdArg,
    effect: effectArg,
    preset: presetArg.optional(),
    position: z
      .number()
      .int()
      .min(1)
      .max(MAX_CHAIN)
      .optional()
      .describe('Where in the chain, 1 first; the end when omitted'),
  }),
  permission: 'mixing.control',
  run: (input, caller) => addEffect(input, writerOf(caller, null)),
})
