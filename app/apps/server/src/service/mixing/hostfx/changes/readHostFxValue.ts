import { chainValue } from './chainValue'
import type { HostFxValue } from './types'
import { mixingLogger } from '../../logger'
import type { MixParamValue } from '../../types'
import { callEngine } from '../engine/callEngine'
import type { ParamDesc } from '../plugins/types'
import { readSlots } from '../store/readSlots'

/** What a Host FX value is now: null when its slot, effect or parameter is gone (or the plug-in doesn't answer). */
export async function readHostFxValue(
  value: HostFxValue,
): Promise<MixParamValue | null> {
  const { target, param } = value
  const slot = readSlots(target.console).find((s) => s.slotId === target.slot)
  if (!slot) return null
  if (param === 'chain') return chainValue(slot.chain)
  const effect = slot.chain.find((e) => e.id === target.effect)
  if (!effect) return null
  if (param === 'bypass') return effect.bypass
  if (param.startsWith('param/')) {
    return effect.params[param.slice('param/'.length)] ?? null
  }
  const id = param.slice('plugin/'.length)
  try {
    const params = (await callEngine('fx.pluginParams', {
      slot: slot.slotId,
      effect: effect.id,
    })) as ParamDesc[]
    return params.find((p) => String(p.id) === id)?.value ?? null
  } catch (error) {
    mixingLogger.warn("Host FX: a plug-in's parameter wasn't read", {
      slotId: slot.slotId,
      effectId: effect.id,
      error: String(error),
    })
    return null
  }
}
