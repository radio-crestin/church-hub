import { basename, join } from 'node:path'

import type { BundleFile } from './bundleFile'
import { bundleNames } from './bundleNames'
import { installedFrom } from './installedFrom'
import { ownPluginFolder } from './ownPluginFolder'
import { pluginFileKind } from './pluginFileKind'
import { refuseRunningPlugins } from './refuseRunningPlugins'
import { syncPluginFolders } from './syncPluginFolders'
import { unzipBundles } from './unzipBundles'
import { writePluginBundles } from './writePluginBundles'
import { requirePluginsAllowed } from '../../settings/requirePluginsAllowed'
import { scanPlugins } from '../scanPlugins'

/**
 * Installs the plug-ins in an uploaded file (a .vst3 or .clap, or a .zip of
 * them) into Church Hub's own plug-in folder, replacing older copies that no
 * chain plays now, then scans for them. Returns what each one holds, or why
 * the scan blocked it (built for another system, crashed while probed).
 * The caller checked it is an administrator: plug-ins are other companies' code.
 */
export async function installPlugin(fileName: string, body: Buffer) {
  requirePluginsAllowed()
  const name = basename(fileName.replaceAll('\\', '/'))
  const kind = pluginFileKind(name)
  const files: BundleFile[] =
    kind === 'zip'
      ? await unzipBundles(body, name)
      : [{ path: name, data: body }]
  const folder = ownPluginFolder()
  await syncPluginFolders()
  await refuseRunningPlugins(bundleNames(files).map((b) => join(folder, b)))
  const bundles = writePluginBundles(files, folder)
  const view = await scanPlugins(false)
  return { installed: installedFrom(view, bundles), scanning: view.scanning }
}
