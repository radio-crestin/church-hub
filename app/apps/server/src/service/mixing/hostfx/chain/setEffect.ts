import { randomUUID } from 'node:crypto'

import { chooseEffect } from './chooseEffect'
import { describeSlot } from './describeSlot'
import { loadPluginPreset } from './loadPluginPreset'
import { requireRunning } from './requireRunning'
import { saveChain } from './saveChain'
import { setPluginParams } from './setPluginParams'
import { slotEffect } from './slotEffect'
import { waitForPlugin } from './waitForPlugin'
import { VIRTUAL_MIXER } from '../../mixers/consoleTag'
import type { HostFxWriter } from '../changes/types'
import { builtInEffect } from '../effects/builtInEffect'
import { engineValues } from '../effects/engineValues'
import { presetValues } from '../effects/presetValues'
import { callEngine } from '../engine/callEngine'
import { inSlotTurn } from '../locks/inSlotTurn'
import { isPluginId } from '../plugins/isPluginId'
import { requirePluginsAllowed } from '../settings/requirePluginsAllowed'
import { activeConsoleId } from '../slots/activeConsoleId'
import { savedSlot } from '../slots/savedSlot'
import type { ChainEffect } from '../types'

export interface SetEffectRequest {
  slotId: string
  effectId?: string
  effect?: string
  preset?: string
  params?: Record<string, number | string>
  bypass?: boolean
  restart?: boolean
}

/**
 * Changes one effect of a slot's chain, in this order: another effect in its
 * place, a preset, parameters, bypass. Built-in effects' values are saved
 * with the slot and reach the engine smoothed; an installed plug-in is
 * waited for, then set (its state comes back from the engine and is saved).
 * In the slot's turn: edits at once each keep the others'. Logged as one
 * change group of `writer`'s, each value with the one it replaced.
 */
export function setEffect(request: SetEffectRequest, writer: HostFxWriter) {
  const consoleId = activeConsoleId()
  return inSlotTurn(consoleId, request.slotId, () =>
    setInTurn(consoleId, request, writer),
  )
}

async function setInTurn(
  consoleId: string,
  request: SetEffectRequest,
  writer: HostFxWriter,
) {
  const log = { writer, groupId: randomUUID() }
  const { slotId, effect, preset, params, bypass, restart } = request
  const slot = savedSlot(consoleId, slotId)
  const current = slotEffect(slot, request.effectId)
  const chosen = effect ? await chooseEffect(effect) : null
  const swapped = chosen !== null && chosen.effect !== current.effect
  const next: ChainEffect = swapped
    ? { ...current, effect: chosen.effect, params: {}, state: null }
    : { ...current, params: { ...current.params } }
  const hasParams = params !== undefined && Object.keys(params).length > 0
  const plugin = isPluginId(next.effect)
  // Its preset, parameters and restart need it running: never while plug-ins are off.
  if (plugin && (restart || preset || hasParams)) requirePluginsAllowed()
  if (!plugin) {
    const builtIn = builtInEffect(next.effect)
    if (preset) next.params = presetValues(builtIn, preset).values
    if (hasParams)
      next.params = { ...next.params, ...engineValues(builtIn, params) }
  }
  if (bypass !== undefined) next.bypass = bypass
  const changed = JSON.stringify(next) !== JSON.stringify(current)
  if (changed) {
    await saveChain(
      slot,
      slot.chain.map((e) => (e.id === next.id ? next : e)),
      log,
    )
  }

  const result: Record<string, unknown> = {}
  if (plugin) {
    if (restart)
      await callEngine('fx.restartPlugin', { slot: slotId, effect: next.id })
    if (swapped || restart || preset || hasParams) {
      const state = await waitForPlugin(slotId, next.id)
      result.plugin = state
      if (preset || hasParams) requireRunning(state)
      if (preset)
        result.presetLoaded = await loadPluginPreset(
          slot,
          next,
          preset,
          state.name,
          log,
        )
      if (hasParams)
        result.applied = await setPluginParams(
          slot,
          next,
          params,
          state.name,
          log,
        )
    }
  }
  return {
    effectId: next.id,
    mixer: VIRTUAL_MIXER,
    ...result,
    slot: await describeSlot(slotId),
  }
}
