import { parseChainValue } from './chainValue'
import type { HostFxValue } from './types'
import { saveChain } from '../chain/saveChain'
import { setPluginParams } from '../chain/setPluginParams'
import { slotEffect } from '../chain/slotEffect'
import { savedSlot } from '../slots/savedSlot'

/**
 * Writes one Host FX value as it was logged (an undo's value before): the
 * whole chain, a bypass, a built-in parameter, or a plug-in's parameter.
 * Logs nothing (its caller does). Run in the slot's turn.
 */
export async function writeHostFxValue({
  target,
  param,
  value,
}: HostFxValue): Promise<void> {
  const slot = savedSlot(target.console, target.slot)
  if (param === 'chain') {
    await saveChain(slot, parseChainValue(String(value)), null)
    return
  }
  const effect = slotEffect(slot, target.effect)
  if (param.startsWith('plugin/')) {
    await setPluginParams(
      slot,
      effect,
      { [param.slice('plugin/'.length)]: Number(value) },
      effect.id,
      null,
    )
    return
  }
  const next =
    param === 'bypass'
      ? { ...effect, bypass: Boolean(value) }
      : {
          ...effect,
          params: {
            ...effect.params,
            [param.slice('param/'.length)]: Number(value),
          },
        }
  await saveChain(
    slot,
    slot.chain.map((e) => (e.id === effect.id ? next : e)),
    null,
  )
}
