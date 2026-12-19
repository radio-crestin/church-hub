import { slotEffect } from './slotEffect'
import { MixingInputError } from '../../console/mixingErrors'
import { findBuiltInEffect } from '../effects/builtInEffect'
import { isPluginId } from '../plugins/isPluginId'
import type { ChainEffect, HostFxSlot } from '../types'

/** An effect of the slot that must run an installed plug-in (its presets, window, settings). */
export function hostedEffect(slot: HostFxSlot, effectId?: string): ChainEffect {
  const effect = slotEffect(slot, effectId)
  if (isPluginId(effect.effect)) return effect
  const name = findBuiltInEffect(effect.effect)?.name ?? effect.effect
  throw new MixingInputError(
    `"${effect.id}" is the built-in ${name}, not an installed plug-in.`,
  )
}
