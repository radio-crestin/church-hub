import { z } from 'zod'

import {
  effectArg,
  effectIdArg,
  effectSlotIdArg,
  paramsArg,
  presetArg,
} from './effectSchemas'
import { setEffect } from '../../hostfx/chain/setEffect'
import { defineTool } from '../../mcp/defineTool'
import { writerOf } from '../../mcp/writerOf'

export const hostFxSetTool = defineTool({
  name: 'host_fx_set',
  description:
    "Pick or adjust one effect of a Host FX slot's chain, the way osc_set_parameter sets the console's FX: effect (puts another " +
    'effect in its place: a built-in one or an installed plug-in by id or name), preset, params, bypass, in that order, all ' +
    'optional. Changes are smoothed (no clicks) and saved with the slot. Tempo delay: set "bpm" from the song\'s tempo. For an ' +
    'installed plug-in it waits for it to load, then `applied` lists the parameters set with their value as the plug-in shows ' +
    'it; `restart` starts a plug-in that crashed or failed again. Returns the slot as it is now, and `mixer`: the virtual mixer, where the change is logged (osc_undo_change undoes it).',
  input: z.object({
    slotId: effectSlotIdArg,
    effectId: effectIdArg,
    effect: effectArg.optional(),
    preset: presetArg.optional(),
    params: paramsArg.optional(),
    bypass: z
      .boolean()
      .optional()
      .describe('true: the effect passes the sound through untouched'),
    restart: z
      .boolean()
      .optional()
      .describe(
        'Installed plug-in: start it again after it crashed too often or failed to load',
      ),
  }),
  permission: 'mixing.control',
  run: (input, caller) => setEffect(input, writerOf(caller, null)),
})
