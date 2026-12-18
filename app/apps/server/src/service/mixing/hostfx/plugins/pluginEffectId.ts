import type { PluginDescription } from './types'

/** The effect id a chain uses for an installed plug-in: `vst3:<class id>`, `clap:<plug-in id>`. */
export function pluginEffectId(plugin: PluginDescription): string {
  return `${plugin.format}:${plugin.uid}`
}
