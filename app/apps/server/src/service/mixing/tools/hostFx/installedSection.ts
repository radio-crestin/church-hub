import { filterPlugins } from '../../hostfx/plugins/filterPlugins'
import { installedPlugins } from '../../hostfx/plugins/installedPlugins'
import { pluginSummary } from '../../hostfx/plugins/pluginSummary'
import type { CatalogView } from '../../hostfx/plugins/types'
import { type PlanText, text } from '../../planText/planText'

/**
 * The installed plug-ins the effect lists show, from the engine's last scan
 * (cached on disk: reading it starts the audio process if it isn't running,
 * which opens no stream, and never scans), with a note when there are none
 * to show: `note` for agents, `said` for the app.
 */
export async function installedSection(category?: string): Promise<{
  catalog: CatalogView | null
  plugins: ReturnType<typeof pluginSummary>[]
  note?: string
  said?: PlanText
}> {
  const catalog = await installedPlugins()
  if (!catalog) {
    return {
      catalog,
      plugins: [],
      note: 'Installed plug-ins are off on this computer: an administrator turns them on (host_fx_settings).',
      said: text('plugins.off'),
    }
  }
  if (!catalog.available) {
    return {
      catalog,
      plugins: [],
      note: "This build can't host installed plug-ins.",
      said: text('plugins.unavailable'),
    }
  }
  const plugins = filterPlugins(
    catalog.plugins.filter((p) => p.effect),
    undefined,
    category,
  ).map(pluginSummary)
  if (catalog.scanning) {
    const [done, of] = catalog.progress
    return {
      catalog,
      plugins,
      note: `Scanning for plug-ins (${done} of ${of}).`,
      said: text('plugins.scanning', { done, of }),
    }
  }
  if (catalog.scannedAt === null) {
    return {
      catalog,
      plugins,
      note: 'Not scanned yet: host_fx_plugins with rescan: true finds them.',
      said: text('plugins.notScanned'),
    }
  }
  return { catalog, plugins }
}
