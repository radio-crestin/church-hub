import { filterPlugins } from '../../hostfx/plugins/filterPlugins'
import { ownBundleOf } from '../../hostfx/plugins/install/ownBundleOf'
import { ownPluginFolder } from '../../hostfx/plugins/install/ownPluginFolder'
import { pluginSummary } from '../../hostfx/plugins/pluginSummary'
import type { CatalogView } from '../../hostfx/plugins/types'

const isoTime = (unixSeconds: number | null) =>
  unixSeconds === null ? null : new Date(unixSeconds * 1000).toISOString()

/** The engine's plug-in catalog as host_fx_plugins shows it. */
export function describeCatalog(
  view: CatalogView,
  text?: string,
  category?: string,
  all?: boolean,
) {
  const plugins = filterPlugins(
    all ? view.plugins : view.plugins.filter((p) => p.effect),
    text,
    category,
  )
  return {
    available: view.available,
    scanning: view.scanning,
    ...(view.scanning && {
      progress: { probed: view.progress[0], of: view.progress[1] },
    }),
    scannedAt: isoTime(view.scannedAt),
    count: plugins.length,
    plugins: plugins.map((p) => ({
      ...pluginSummary(p),
      ...(all && { effect: p.effect }),
      features: p.features,
      version: p.version,
      // Installed from Church Hub: it can remove it too (host_fx_plugins uninstall).
      ...(ownBundleOf(p.path) && { removable: true }),
    })),
    blocked: view.blocked.map((b) => ({
      path: b.path,
      reason: b.reason,
      at: isoTime(b.at),
    })),
    folders: view.folders.map((folder) => ({
      ...folder,
      // Church Hub's own: where the plug-ins installed from it go.
      ...(folder.path === ownPluginFolder() && { own: true }),
    })),
  }
}
