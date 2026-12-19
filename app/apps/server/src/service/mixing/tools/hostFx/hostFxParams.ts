import { z } from 'zod'

import { effectIdArg, effectSlotIdArg } from './effectSchemas'
import { slotEffect } from '../../hostfx/chain/slotEffect'
import { builtInEffect } from '../../hostfx/effects/builtInEffect'
import { builtInParams } from '../../hostfx/effects/builtInParams'
import { callEngine } from '../../hostfx/engine/callEngine'
import { describeParam } from '../../hostfx/plugins/describeParam'
import { filterParams } from '../../hostfx/plugins/filterParams'
import { isPluginId } from '../../hostfx/plugins/isPluginId'
import type { ParamDesc } from '../../hostfx/plugins/types'
import { activeConsoleId } from '../../hostfx/slots/activeConsoleId'
import { savedSlot } from '../../hostfx/slots/savedSlot'
import { defineTool } from '../../mcp/defineTool'

export const hostFxParamsTool = defineTool({
  name: 'host_fx_params',
  description:
    "Every parameter of one effect in a Host FX slot's chain with its value now: id, name, group, unit, range (min, max) and " +
    'default in its own units, value, text (the value as it shows it: "-12.0 dB", "Hall"), choices for stepped ones. For an ' +
    'installed plug-in (which can have hundreds; it must be running) and for built-in effects alike. Set them with host_fx_set ' +
    'params, by id or name.',
  input: z.object({
    slotId: effectSlotIdArg,
    effectId: effectIdArg,
    filter: z
      .string()
      .min(1)
      .optional()
      .describe(
        'Only parameters whose name or group contains this ("decay", "band 2")',
      ),
  }),
  permission: 'mixing.view',
  readOnly: true,
  run: async ({ slotId, effectId, filter }) => {
    const effect = slotEffect(savedSlot(activeConsoleId(), slotId), effectId)
    if (!isPluginId(effect.effect)) {
      const builtIn = builtInEffect(effect.effect)
      const params = builtInParams(builtIn, effect.params, filter)
      return {
        slotId,
        effectId: effect.id,
        effect: { id: builtIn.id, name: builtIn.name },
        count: params.length,
        params,
      }
    }
    const all = (await callEngine('fx.pluginParams', {
      slot: slotId,
      effect: effect.id,
    })) as ParamDesc[]
    const params = filterParams(all, filter).map(describeParam)
    return {
      slotId,
      effectId: effect.id,
      effect: { id: effect.effect, installed: true },
      count: params.length,
      ...(filter && { of: all.filter((p) => !p.hidden).length }),
      params,
    }
  },
})
