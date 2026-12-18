import { activeEngineSlots } from '../../hostfx/engine/activeEngineSlots'
import { filterPlugins } from '../../hostfx/plugins/filterPlugins'
import { installedPlugins } from '../../hostfx/plugins/installedPlugins'
import { pluginSummary } from '../../hostfx/plugins/pluginSummary'
import type { CatalogView } from '../../hostfx/plugins/types'

/**
 * The installed plug-ins the effect lists show, read only from an engine
 * that runs already (listing effects never starts it), with a note when
 * there are none to show.
 */
export async function installedSection(category?: string): Promise<{
  catalog: CatalogView | null
  plugins: ReturnType<typeof pluginSummary>[]
  note?: string
}> {
  if (activeEngineSlots.size === 0) {
    return {
      catalog: null,
      plugins: [],
      note: 'Installed plug-ins are listed by host_fx_plugins (the engine is not running now).',
    }
  }
  const catalog = await installedPlugins()
  if (!catalog) {
    return {
      catalog,
      plugins: [],
      note: 'Installed plug-ins are off on this computer: an administrator turns them on (host_fx_settings).',
    }
  }
  if (!catalog.available) {
    return {
      catalog,
      plugins: [],
      note: "This build can't host installed plug-ins.",
    }
  }
  const plugins = filterPlugins(
    catalog.plugins.filter((p) => p.effect),
    undefined,
    category,
  ).map(pluginSummary)
  const note = catalog.scanning
    ? `Scanning for plug-ins (${catalog.progress[0]} of ${catalog.progress[1]}).`
    : catalog.scannedAt === null
      ? 'Not scanned yet: host_fx_plugins with rescan: true finds them.'
      : undefined
  return { catalog, plugins, ...(note && { note }) }
}
