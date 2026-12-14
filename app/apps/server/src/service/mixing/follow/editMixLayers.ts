import { deleteMixLayer } from './deleteMixLayer'
import { mixesChanged } from './mixesChanged'
import { readMixLayer } from './readMixLayers'
import type { MixLayer, MixLayerScope } from './types'
import { upsertMixLayer } from './upsertMixLayer'
import { mixValueKey } from '../changes/mixValueKey'
import type { MixValue } from '../types'

const keyOf = (value: Pick<MixValue, 'target' | 'param'>) =>
  mixValueKey(value.target, value.param)

/** One value per parameter: a later one replaces an earlier. */
const oneValueEach = (values: MixValue[]) => [
  ...new Map(values.map((value) => [keyOf(value), value])).values(),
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

/**
 * Changes some values of a layer, the rest kept: `set` adds or replaces
 * values, `remove` drops parameters. A layer left empty is removed (null).
 */
export function patchMixLayer(
  scope: MixLayerScope,
  key: string,
  set: MixValue[],
  remove: Pick<MixValue, 'target' | 'param'>[],
): MixLayer | null {
  const dropped = new Set([...remove, ...set].map(keyOf))
  const kept = (readMixLayer(scope, key)?.values ?? []).filter(
    (value) => !dropped.has(keyOf(value)),
  )
  const values = [...kept, ...set]
  if (values.length > 0) return saveMixLayer(scope, key, values)
  removeMixLayer(scope, key)
  return null
}
