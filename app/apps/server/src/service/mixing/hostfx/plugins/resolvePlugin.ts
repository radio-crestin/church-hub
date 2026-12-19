import { pickOne } from './pickOne'
import { pluginEffectId } from './pluginEffectId'
import type { PluginDescription } from './types'

/** An installed plug-in by its effect id or name ("ValhallaRoom", "FabFilter Pro-Q 3"); effects before instruments. */
export function resolvePlugin(
  plugins: PluginDescription[],
  wanted: string,
): PluginDescription | undefined {
  const keys = (p: PluginDescription) => [
    pluginEffectId(p),
    p.name,
    `${p.vendor} ${p.name}`,
  ]
  return (
    pickOne(
      plugins.filter((p) => p.effect),
      wanted,
      keys,
    ) ?? pickOne(plugins, wanted, keys)
  )
}
