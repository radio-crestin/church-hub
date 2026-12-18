import type { MixValueInput } from './schemas'
import { normalizeMixValues } from '../console/normalizeMixValues'
import { parseTargetKey } from '../parseTargetKey'
import type { MixValue } from '../types'

/** Agents' values (target keys) as typed mix values. */
export function toMixValues(values: MixValueInput[]): MixValue[] {
  return normalizeMixValues(
    values.map(({ target, param, value }) => ({
      target: parseTargetKey(target),
      param,
      value,
    })),
  )
}
