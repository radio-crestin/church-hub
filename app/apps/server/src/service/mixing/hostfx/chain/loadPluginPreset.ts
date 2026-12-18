import { callEngine } from '../engine/callEngine'
import { resolvePreset } from '../plugins/resolvePreset'
import type { PluginPresets } from '../plugins/types'

/** Loads an installed plug-in's preset by name (a file's before a factory one); what loaded. */
export async function loadPluginPreset(
  slotId: string,
  effectId: string,
  name: string,
  pluginName: string,
) {
  const target = { slot: slotId, effect: effectId }
  const presets = (await callEngine(
    'fx.pluginPresets',
    target,
  )) as PluginPresets
  return (await callEngine('fx.loadPluginPreset', {
    ...target,
    name: resolvePreset(presets, name, pluginName),
  })) as { name: string; source: 'file' | 'factory' }
}
