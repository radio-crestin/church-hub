import { randomUUID } from 'node:crypto'

import { chooseEffect } from './chooseEffect'
import { describeSlot } from './describeSlot'
import { loadPluginPreset } from './loadPluginPreset'
import { newEffectId } from './newEffectId'
import { saveChain } from './saveChain'
import { PLUGIN_LOAD_MS, waitForPlugin } from './waitForPlugin'
import { MixingInputError } from '../../console/mixingErrors'
import { VIRTUAL_MIXER } from '../../mixers/consoleTag'
import { text } from '../../planText/planText'
import type { HostFxWriter } from '../changes/types'
import { presetValues } from '../effects/presetValues'
import { inSlotTurn } from '../locks/inSlotTurn'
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
 * plug-in is waited for (up to 20 s), then its preset loads. In the slot's
 * turn: edits at once each keep the others'. Logged as one change group of
 * `writer`'s: the chain, then a plug-in preset's parameters.
 */
export function addEffect(request: AddEffectRequest, writer: HostFxWriter) {
  const consoleId = activeConsoleId()
  return inSlotTurn(consoleId, request.slotId, () =>
    addInTurn(consoleId, request, writer),
  )
}

async function addInTurn(
  consoleId: string,
  { slotId, effect, preset, position }: AddEffectRequest,
  writer: HostFxWriter,
) {
  const log = { writer, groupId: randomUUID() }
  const slot = savedSlot(consoleId, slotId)
  if (slot.chain.length >= MAX_CHAIN) {
    throw new MixingInputError(
      `"${slot.name}" already has ${MAX_CHAIN} effects, the most a slot holds: remove one first (host_fx_remove).`,
      text('refused.chainFull', { name: slot.name, max: MAX_CHAIN }),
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
  await saveChain(slot, chain, log)
  if (chosen.builtIn)
    return {
      effectId: entry.id,
      mixer: VIRTUAL_MIXER,
      slot: await describeSlot(slotId),
    }

  const state = await waitForPlugin(slotId, entry.id)
  const plugin =
    state.state === 'running'
      ? `${state.name} is running.`
      : state.state === 'loading'
        ? `${state.name} is still loading after ${PLUGIN_LOAD_MS / 1000} s: check host_fx_slots.`
        : `${state.name} ${state.state}${state.message ? `: ${state.message}` : ''}. host_fx_set with restart: true tries again, or pick another effect.`
  const presetLoaded =
    preset && state.state === 'running'
      ? await loadPluginPreset(slot, entry, preset, state.name, log)
      : undefined
  return {
    effectId: entry.id,
    mixer: VIRTUAL_MIXER,
    plugin,
    ...(presetLoaded && { presetLoaded }),
    slot: await describeSlot(slotId),
  }
}
