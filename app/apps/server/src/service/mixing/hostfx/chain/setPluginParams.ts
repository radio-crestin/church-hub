import { logHostFxWrites } from '../changes/logHostFxWrites'
import { pluginWrites } from '../changes/pluginWrites'
import type { ChainLog } from '../changes/types'
import { round } from '../effects/round'
import { callEngine } from '../engine/callEngine'
import { paramSet } from '../plugins/paramSet'
import { resolveParam } from '../plugins/resolveParam'
import type { ParamDesc } from '../plugins/types'
import type { ChainEffect, HostFxSlot } from '../types'

/**
 * Sets an installed plug-in's parameters by id or name, as numbers or text;
 * those set, as the plug-in shows them now. Given `log`, each one that moved
 * is logged with its value before (an undo logs its own).
 */
export async function setPluginParams(
  slot: HostFxSlot,
  effect: ChainEffect,
  params: Record<string, number | string>,
  pluginName: string,
  log: ChainLog | null,
) {
  const target = { slot: slot.slotId, effect: effect.id }
  const all = (await callEngine('fx.pluginParams', target)) as ParamDesc[]
  const values = Object.entries(params).map(([key, value]) =>
    paramSet(resolveParam(all, key, pluginName), value, pluginName),
  )
  const applied = (await callEngine('fx.setPluginParams', {
    ...target,
    values,
  })) as ParamDesc[]
  if (log) logHostFxWrites(pluginWrites(slot, effect, all, applied), log)
  const set = new Set(values.map((v) => v.param))
  return applied
    .filter((p) => set.has(String(p.id)))
    .map((p) => ({
      id: p.id,
      name: p.name,
      value: round(p.value, 4),
      text: p.text,
    }))
}
