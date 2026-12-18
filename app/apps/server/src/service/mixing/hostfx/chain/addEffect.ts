import { chooseEffect } from './chooseEffect'
import { describeSlot } from './describeSlot'
import { loadPluginPreset } from './loadPluginPreset'
import { newEffectId } from './newEffectId'
import { saveChain } from './saveChain'
import { PLUGIN_LOAD_MS, waitForPlugin } from './waitForPlugin'
import { MixingInputError } from '../../console/mixingErrors'
import { presetValues } from '../effects/presetValues'
import { activeConsoleId } from '../slots/activeConsoleId'
import { savedSlot } from '../slots/savedSlot'
import type { ChainEffect } from '../types'

/** Effects a slot's chain holds at most. */
export const MAX_CHAIN = 8

export interface AddEffectRequest {
  slotId: string
  effect: string
  preset?: string
  /** 1-based place in the chain; the end when omitted. */
  position?: number
}

/**
 * Adds an effect to a routed slot's chain (at the end, or at `position`) and
 * has the engine run it. A built-in effect starts on its preset; an installed
 * plug-in is waited for (up to 20 s), then its preset loads.
 */
export async function addEffect({
  slotId,
  effect,
  preset,
  position,
}: AddEffectRequest) {
  const slot = savedSlot(activeConsoleId(), slotId)
  if (slot.chain.length >= MAX_CHAIN) {
    throw new MixingInputError(
      `"${slot.name}" already has ${MAX_CHAIN} effects, the most a slot holds: remove one first (host_fx_remove).`,
    )
  }
  const chosen = await chooseEffect(effect)
  const entry: ChainEffect = {
    id: newEffectId(slot.chain, chosen),
    effect: chosen.effect,
    bypass: false,
    params:
      chosen.builtIn && preset
        ? presetValues(chosen.builtIn, preset).values
        : {},
    state: null,
  }
  const chain = [...slot.chain]
  chain.splice(
    Math.min(position ?? chain.length + 1, chain.length + 1) - 1,
    0,
    entry,
  )
  await saveChain(slot, chain)
  if (chosen.builtIn)
    return { effectId: entry.id, slot: await describeSlot(slotId) }

  const state = await waitForPlugin(slotId, entry.id)
  const plugin =
    state.state === 'running'
      ? `${state.name} is running.`
      : state.state === 'loading'
        ? `${state.name} is still loading after ${PLUGIN_LOAD_MS / 1000} s: check host_fx_slots.`
        : `${state.name} ${state.state}${state.message ? `: ${state.message}` : ''}. host_fx_set with restart: true tries again, or pick another effect.`
  const presetLoaded =
    preset && state.state === 'running'
      ? await loadPluginPreset(slotId, entry.id, preset, state.name)
      : undefined
  return {
    effectId: entry.id,
    plugin,
    ...(presetLoaded && { presetLoaded }),
    slot: await describeSlot(slotId),
  }
}
