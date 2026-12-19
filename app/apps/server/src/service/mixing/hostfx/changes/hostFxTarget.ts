import type { HostFxTarget } from '../../types'
import { findBuiltInEffect } from '../effects/builtInEffect'
import type { ChainEffect, HostFxSlot } from '../types'

/** A slot's chain, or one effect of it, as the change log names it ("Vox Chain · Vocal Plate"). */
export function hostFxTarget(
  slot: HostFxSlot,
  effect?: ChainEffect,
): HostFxTarget {
  const target = {
    kind: 'hostfx' as const,
    console: slot.consoleId,
    slot: slot.slotId,
  }
  if (!effect) return { ...target, label: slot.name }
  const name = findBuiltInEffect(effect.effect)?.name ?? effect.id
  return {
    ...target,
    effect: effect.id,
    type: effect.effect,
    label: `${slot.name} · ${name}`,
  }
}
