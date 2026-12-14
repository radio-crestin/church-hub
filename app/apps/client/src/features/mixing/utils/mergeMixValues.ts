import { mixValueKey } from './mixValueKey'
import type { MixValue } from '../types'

/** Both lists' settings, one per parameter: `extra` wins where both set it. */
export function mergeMixValues(
  base: MixValue[],
  extra: MixValue[],
): MixValue[] {
  const merged = new Map(base.map((value) => [mixValueKey(value), value]))
  for (const value of extra) merged.set(mixValueKey(value), value)
  return [...merged.values()]
}
