import { deleteMixLayer } from './deleteMixLayer'
import { mixesChanged } from './mixesChanged'
import type { MixLayer, MixLayerScope } from './types'
import { upsertMixLayer } from './upsertMixLayer'
import { mixValueKey } from '../changes/mixValueKey'
import type { MixValue } from '../types'

/** One value per parameter: a later one replaces an earlier. */
const oneValueEach = (values: MixValue[]) => [
  ...new Map(
    values.map((value) => [mixValueKey(value.target, value.param), value]),
  ).values(),
]

/** Saves the default mix or an override, and the console follows it if it applies now. */
export function saveMixLayer(
  scope: MixLayerScope,
  key: string,
  values: MixValue[],
): MixLayer {
  const layer = upsertMixLayer(scope, key, oneValueEach(values))
  mixesChanged(`The ${scope} mix was saved`)
  return layer
}

/** Removes an override (or clears the default mix); what it set goes back to the layer below. */
export function removeMixLayer(scope: MixLayerScope, key: string): boolean {
  const removed = deleteMixLayer(scope, key)
  if (removed) mixesChanged(`The ${scope} mix was removed`)
  return removed
}
