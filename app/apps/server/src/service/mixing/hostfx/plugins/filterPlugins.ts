import { compact } from './compact'
import { pluginEffectId } from './pluginEffectId'
import type { PluginDescription } from './types'

/** Plug-ins whose name, vendor, category or features contain the text (all with none). */
export function filterPlugins(
  plugins: PluginDescription[],
  text?: string,
  category?: string,
): PluginDescription[] {
  const wanted = text ? compact(text) : ''
  return plugins.filter(
    (p) =>
      (!category || p.category === category) &&
      (!wanted ||
        [
          p.name,
          p.vendor,
          `${p.vendor}${p.name}`,
          p.category,
          ...p.features,
          pluginEffectId(p),
        ].some((field) => compact(field).includes(wanted))),
  )
}
