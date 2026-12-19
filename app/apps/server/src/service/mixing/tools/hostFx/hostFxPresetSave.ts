import { z } from 'zod'

import { effectIdArg, effectSlotIdArg } from './effectSchemas'
import { hostedEffect } from '../../hostfx/chain/hostedEffect'
import { callEngine } from '../../hostfx/engine/callEngine'
import type { PresetFile } from '../../hostfx/plugins/types'
import { activeConsoleId } from '../../hostfx/slots/activeConsoleId'
import { savedSlot } from '../../hostfx/slots/savedSlot'
import { defineTool } from '../../mcp/defineTool'

export const hostFxPresetSaveTool = defineTool({
  name: 'host_fx_preset_save',
  description:
    "Save an installed plug-in's settings in a slot's chain as a preset of the user's (replaces their preset with the same " +
    'name); its slot must be playing. VST3 presets go where DAWs find them too. Built-in effects have fixed presets: their ' +
    'settings are saved with the slot.',
  input: z.object({
    slotId: effectSlotIdArg,
    effectId: effectIdArg,
    name: z
      .string()
      .min(1)
      .max(80)
      .describe('The preset\'s name ("Sunday lead vocal")'),
  }),
  permission: 'mixing.control',
  run: async ({ slotId, effectId, name }) => {
    const effect = hostedEffect(savedSlot(activeConsoleId(), slotId), effectId)
    const saved = (await callEngine('fx.savePluginPreset', {
      slot: slotId,
      effect: effect.id,
      name,
    })) as PresetFile
    return {
      saved: {
        name: saved.name,
        path: saved.path,
        ...(saved.folder && { folder: saved.folder }),
        scope: saved.scope,
      },
    }
  },
})
