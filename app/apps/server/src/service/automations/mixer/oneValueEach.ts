import { mixValueKey } from '../../mixing/changes/mixValueKey'
import type { MixValue } from '../../mixing/types'

/** One value per setting: a later one replaces an earlier. */
export const oneValueEach = (values: MixValue[]): MixValue[] => [
  ...new Map(
    values.map((value) => [mixValueKey(value.target, value.param), value]),
  ).values(),
]
