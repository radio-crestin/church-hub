import { rmSync } from 'node:fs'

import { ownBundleOf } from './ownBundleOf'
import { refuseRunningPlugins } from './refuseRunningPlugins'
import { MixingInputError } from '../../../console/mixingErrors'
import { text } from '../../../planText/planText'
import { callEngine } from '../../engine/callEngine'
import { pluginEffectId } from '../pluginEffectId'
import { scanPlugins } from '../scanPlugins'
import type { CatalogView } from '../types'

/**
 * Deletes a plug-in installed from Church Hub (its whole .vst3 or .clap, with
 * any other plug-ins it holds) once no chain plays it, then scans again.
 * One installed some other way stays: its own uninstaller removes it.
 */
export async function uninstallPlugin(effectId: string): Promise<CatalogView> {
  const catalog = (await callEngine('fx.plugins', {})) as CatalogView
  const plugin = catalog.plugins.find((p) => pluginEffectId(p) === effectId)
  if (!plugin) {
    throw new MixingInputError(
      `No installed plug-in is ${effectId}: host_fx_plugins lists them.`,
    )
  }
  const bundle = ownBundleOf(plugin.path)
  if (!bundle) {
    throw new MixingInputError(
      `${plugin.name} wasn't installed from Church Hub (${plugin.path}): remove it with its own uninstaller.`,
      text('refused.pluginNotOurs', { name: plugin.name }),
    )
  }
  await refuseRunningPlugins([bundle])
  rmSync(bundle, { recursive: true, force: true })
  return scanPlugins(false)
}
