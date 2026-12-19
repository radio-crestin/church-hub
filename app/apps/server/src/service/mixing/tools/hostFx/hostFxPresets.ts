import { z } from 'zod'

import { effectIdArg, effectSlotIdArg } from './effectSchemas'
import { slotEffect } from '../../hostfx/chain/slotEffect'
import { builtInEffect } from '../../hostfx/effects/builtInEffect'
import { callEngine } from '../../hostfx/engine/callEngine'
import { isPluginId } from '../../hostfx/plugins/isPluginId'
import type { PluginPresets } from '../../hostfx/plugins/types'
import { activeConsoleId } from '../../hostfx/slots/activeConsoleId'
import { savedSlot } from '../../hostfx/slots/savedSlot'
import { defineTool } from '../../mcp/defineTool'

export const hostFxPresetsTool = defineTool({
  name: 'host_fx_presets',
  description:
    "One effect's presets in a Host FX slot's chain. Installed plug-in: its factory presets and preset files (VST3 .vstpreset " +
    "files are shared with the user's DAWs; `folder` is their category). Built-in effect: its presets with what each is for. " +
    "Load one with host_fx_set preset; save an installed plug-in's settings now as a preset with host_fx_preset_save.",
  input: z.object({ slotId: effectSlotIdArg, effectId: effectIdArg }),
  permission: 'mixing.view',
  readOnly: true,
  run: async ({ slotId, effectId }) => {
    const effect = slotEffect(savedSlot(activeConsoleId(), slotId), effectId)
    if (!isPluginId(effect.effect)) {
      const builtIn = builtInEffect(effect.effect)
      return {
        slotId,
        effectId: effect.id,
        effect: { id: builtIn.id, name: builtIn.name },
        presets: builtIn.presets.map((p) => ({
          name: p.name,
          description: p.description,
        })),
      }
    }
    const presets = (await callEngine('fx.pluginPresets', {
      slot: slotId,
      effect: effect.id,
    })) as PluginPresets
    return {
      slotId,
      effectId: effect.id,
      effect: { id: effect.effect, installed: true },
      factory: presets.factory,
      files: presets.files.map((f) => ({
        name: f.name,
        ...(f.folder && { folder: f.folder }),
        scope: f.scope,
      })),
    }
  },
})
