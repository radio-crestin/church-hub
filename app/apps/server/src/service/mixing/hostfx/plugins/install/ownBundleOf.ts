import { isAbsolute, join, relative } from 'node:path'

import { ownPluginFolder } from './ownPluginFolder'

/**
 * The .vst3 or .clap installed from Church Hub that holds `path`, right inside
 * its own plug-in folder; null for a plug-in installed any other way (never
 * the folder itself, nor anything above it).
 */
export function ownBundleOf(path: string): string | null {
  const folder = ownPluginFolder()
  const within = relative(folder, path)
  const top = within.split(/[\\/]/)[0] ?? ''
  if (isAbsolute(within) || !/\.(vst3|clap)$/i.test(top)) return null
  return join(folder, top)
}
