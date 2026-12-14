import { followBaseline } from './followBaseline'
import type { EffectiveMixValue } from './types'
import { readMixValue } from '../console/readMixValue'
import type { MixValue } from '../types'

/** A fader read back can be a step off what was written. */
const LEVEL_TOLERANCE_DB = 0.25

const sameValue = (a: boolean | number, b: boolean | number) =>
  typeof a === 'number' && typeof b === 'number'
    ? Math.abs(a - b) < LEVEL_TOLERANCE_DB
    : a === b

const withValue = (value: MixValue, current: boolean | number) =>
  ({ ...value, value: current }) as MixValue

/** What the console must get: the effective mix, plus the values no layer sets any more, back to what they were. */
async function targetMix(
  effective: Map<string, EffectiveMixValue>,
  defaultKeys: Set<string>,
): Promise<MixValue[]> {
  const target = new Map<string, MixValue>()
  for (const [key, original] of followBaseline) {
    if (effective.has(key) && !defaultKeys.has(key)) continue
    followBaseline.delete(key)
    if (!effective.has(key)) target.set(key, original)
  }
  for (const [key, { value, scope }] of effective) {
    const overridesOnly = scope !== 'default' && !defaultKeys.has(key)
    if (overridesOnly && !followBaseline.has(key)) {
      followBaseline.set(key, withValue(value, await readMixValue(value)))
    }
    target.set(key, value)
  }
  return [...target.values()]
}

/**
 * The changes that bring the console to the effective mix: only what differs
 * from what it has now. A value only an override sets is remembered as it
 * was before (followBaseline), and written back once no layer sets it.
 */
export async function mixDifferences(
  effective: Map<string, EffectiveMixValue>,
  defaultKeys: Set<string>,
): Promise<MixValue[]> {
  const changes: MixValue[] = []
  for (const value of await targetMix(effective, defaultKeys)) {
    if (!sameValue(await readMixValue(value), value.value)) changes.push(value)
  }
  return changes
}
