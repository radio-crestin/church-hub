import { MixingInputError } from '../../console/mixingErrors'
import type { ChainEffect, HostFxSlot } from '../types'

/** An effect of the slot's chain by its id; with none given, the slot's only effect. */
export function slotEffect(slot: HostFxSlot, effectId?: string): ChainEffect {
  const ids = slot.chain.map((e) => e.id).join(', ')
  const [only, ...more] = slot.chain
  if (effectId === undefined) {
    if (only && more.length === 0) return only
    throw new MixingInputError(
      slot.chain.length === 0
        ? `"${slot.name}" has no effects yet: add one with host_fx_add.`
        : `"${slot.name}" has ${slot.chain.length} effects: say which with effectId (${ids}).`,
    )
  }
  const effect = slot.chain.find((e) => e.id === effectId)
  if (effect) return effect
  throw new MixingInputError(
    `"${slot.name}" has no effect "${effectId}". ${ids ? `It has: ${ids}.` : 'It has none yet: add one with host_fx_add.'}`,
  )
}
