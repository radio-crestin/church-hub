import { round } from '../effects/round'
import { callEngine } from '../engine/callEngine'
import { paramSet } from '../plugins/paramSet'
import { resolveParam } from '../plugins/resolveParam'
import type { ParamDesc } from '../plugins/types'

/** Sets an installed plug-in's parameters by id or name, as numbers or text; those set, as the plug-in shows them now. */
export async function setPluginParams(
  slotId: string,
  effectId: string,
  params: Record<string, number | string>,
  pluginName: string,
) {
  const target = { slot: slotId, effect: effectId }
  const all = (await callEngine('fx.pluginParams', target)) as ParamDesc[]
  const values = Object.entries(params).map(([key, value]) =>
    paramSet(resolveParam(all, key, pluginName), value, pluginName),
  )
  const applied = (await callEngine('fx.setPluginParams', {
    ...target,
    values,
  })) as ParamDesc[]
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
