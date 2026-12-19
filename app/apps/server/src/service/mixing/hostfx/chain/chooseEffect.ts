import type { BuiltInEffect } from '../catalog/types'
import { findBuiltInEffect } from '../effects/builtInEffect'
import { installedPlugins } from '../plugins/installedPlugins'
import { isPluginId } from '../plugins/isPluginId'
import { pluginEffectId } from '../plugins/pluginEffectId'
import { resolvePlugin } from '../plugins/resolvePlugin'
import { unknownEffect } from '../plugins/unknownEffect'
import { requirePluginsAllowed } from '../settings/requirePluginsAllowed'

export interface ChosenEffect {
  /** The id a chain keeps: `plate`, `vst3:…`. */
  effect: string
  name: string
  builtIn?: BuiltInEffect
}

/**
 * A built-in effect by id or name, else an installed plug-in by effect id or
 * name (only once an administrator allowed plug-ins); the error names close
 * matches.
 */
export async function chooseEffect(wanted: string): Promise<ChosenEffect> {
  const builtIn = findBuiltInEffect(wanted)
  if (builtIn) return { effect: builtIn.id, name: builtIn.name, builtIn }
  const catalog = await installedPlugins()
  if (!catalog && isPluginId(wanted.trim())) requirePluginsAllowed()
  const plugin = catalog && resolvePlugin(catalog.plugins, wanted)
  if (plugin) return { effect: pluginEffectId(plugin), name: plugin.name }
  // An effect id the catalog doesn't list (not scanned yet): the engine waits for it.
  if (catalog && isPluginId(wanted.trim()))
    return { effect: wanted.trim(), name: wanted.trim() }
  throw unknownEffect(wanted, catalog?.plugins ?? null)
}
