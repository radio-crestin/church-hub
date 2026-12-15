import { mixValueKey } from './mixValueKey'
import type { MixValue } from '../types'

/** A layer's values by parameter key. */
export function layerValuesMap(values: MixValue[] | undefined) {
  return new Map((values ?? []).map((value) => [mixValueKey(value), value]))
}
