import { insideBundle } from './insideBundle'
import { MixingConflictError } from '../../../console/mixingErrors'
import { text } from '../../../planText/planText'
import { callEngine } from '../../engine/callEngine'
import { liveEngineStatus } from '../../engine/liveEngineStatus'
import { pluginEffectId } from '../pluginEffectId'
import type { CatalogView } from '../types'

/**
 * Refuses to replace or delete plug-ins a Host FX chain plays now: on
 * Windows its files are locked, and anywhere the sound would stop mid-service.
 */
export async function refuseRunningPlugins(bundles: string[]): Promise<void> {
  const status = await liveEngineStatus()
  if (!status) return
  const playing = new Set(
    status.slots.flatMap((slot) => slot.effects.map((effect) => effect.effect)),
  )
  const catalog = (await callEngine('fx.plugins', {})) as CatalogView
  const running = catalog.plugins.find(
    (plugin) =>
      playing.has(pluginEffectId(plugin)) &&
      bundles.some((bundle) => insideBundle(plugin.path, bundle)),
  )
  if (!running) return
  throw new MixingConflictError(
    `${running.name} plays in a Host FX chain now: take it out of the chain first.`,
    text('busy.pluginPlaying', { name: running.name }),
  )
}
