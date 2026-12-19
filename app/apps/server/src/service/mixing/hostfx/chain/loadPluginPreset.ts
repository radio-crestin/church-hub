import { logHostFxWrites } from '../changes/logHostFxWrites'
import { pluginWrites } from '../changes/pluginWrites'
import type { ChainLog } from '../changes/types'
import { callEngine } from '../engine/callEngine'
import { resolvePreset } from '../plugins/resolvePreset'
import type { ParamDesc, PluginPresets } from '../plugins/types'
import type { ChainEffect, HostFxSlot } from '../types'

/**
 * Loads an installed plug-in's preset by name (a file's before a factory
 * one); what loaded. The parameters it moved are logged with their values
 * before, so an undo sets them back.
 */
export async function loadPluginPreset(
  slot: HostFxSlot,
  effect: ChainEffect,
  name: string,
  pluginName: string,
  log: ChainLog,
) {
  const target = { slot: slot.slotId, effect: effect.id }
  const presets = (await callEngine(
    'fx.pluginPresets',
    target,
  )) as PluginPresets
  const before = (await callEngine('fx.pluginParams', target)) as ParamDesc[]
  const loaded = (await callEngine('fx.loadPluginPreset', {
    ...target,
    name: resolvePreset(presets, name, pluginName),
  })) as { name: string; source: 'file' | 'factory' }
  const after = (await callEngine('fx.pluginParams', target)) as ParamDesc[]
  logHostFxWrites(pluginWrites(slot, effect, before, after), log)
  return loaded
}
