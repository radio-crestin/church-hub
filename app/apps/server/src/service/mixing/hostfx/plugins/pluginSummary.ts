import { pluginEffectId } from './pluginEffectId'
import type { PluginDescription } from './types'

/** An installed plug-in, short: what the effect lists show. */
export function pluginSummary(plugin: PluginDescription) {
  return {
    id: pluginEffectId(plugin),
    name: plugin.name,
    vendor: plugin.vendor,
    format: plugin.format,
    category: plugin.category,
    installed: true as const,
  }
}
