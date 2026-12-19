import { insideBundle } from './insideBundle'
import { pluginSummary } from '../pluginSummary'
import type { CatalogView } from '../types'

/** What the scan found in the plug-ins just written: each one's plug-ins, or why it was blocked. */
export function installedFrom(view: CatalogView, bundles: string[]) {
  return bundles.map((bundle) => {
    const plugins = view.plugins.filter((p) => insideBundle(p.path, bundle))
    const blocked = view.blocked.find((b) => b.path === bundle)
    return {
      path: bundle,
      plugins: plugins.map(pluginSummary),
      ...(blocked && { blocked: blocked.reason }),
    }
  })
}
