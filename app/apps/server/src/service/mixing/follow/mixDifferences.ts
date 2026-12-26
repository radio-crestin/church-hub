import { followBaseline } from './followBaseline'
import { followedStamp, followedValues } from './followedValues'
import type { EffectiveMixValue } from './types'
import { mixValueKey } from '../changes/mixValueKey'
import { readMixValues } from '../console/readMixValues'
import type { MixParamValue, MixValue } from '../types'

/** A fader read back can be a step off what was written. */
const LEVEL_TOLERANCE_DB = 0.25
/** A frequency or a time read back can be a step off too: a step of its own scale. */
const RELATIVE_TOLERANCE = 0.01

const sameValue = (a: MixParamValue, b: MixParamValue) =>
  typeof a === 'number' && typeof b === 'number'
    ? Math.abs(a - b) <
      Math.max(LEVEL_TOLERANCE_DB, Math.abs(b) * RELATIVE_TOLERANCE)
    : a === b

const withValue = (value: MixValue, current: MixParamValue) =>
  ({ ...value, value: current }) as MixValue

/** The values no layer sets any more, as they were before an override set them (and forgets them). */
function takeRestorations(
  effective: Map<string, EffectiveMixValue>,
  defaultKeys: Set<string>,
): MixValue[] {
  const restore: MixValue[] = []
  for (const [key, original] of followBaseline) {
    if (effective.has(key) && !defaultKeys.has(key)) continue
    followBaseline.delete(key)
    if (!effective.has(key)) restore.push(original)
  }
  return restore
}

/** Remembers what the console has for a value only an override sets, the first time it does. */
function rememberBefore(
  { value, scope }: EffectiveMixValue,
  current: MixParamValue,
  defaultKeys: Set<string>,
): void {
  const key = mixValueKey(value.target, value.param)
  if (scope === 'default' || defaultKeys.has(key) || followBaseline.has(key)) {
    return
  }
  followBaseline.set(key, withValue(value, current))
}

/**
 * The changes that bring the console to the effective mix: only what this
 * moment changes (followedValues) and differs from what it has now. A value only an override sets is remembered as it
 * was before (followBaseline), and written back once no layer sets it.
 */
export async function mixDifferences(
  effective: Map<string, EffectiveMixValue>,
  defaultKeys: Set<string>,
): Promise<MixValue[]> {
  const restore = takeRestorations(effective, defaultKeys)
  const entries = [...effective].flatMap(([key, entry]) =>
    followedValues.get(key) === followedStamp(entry) ? [] : [entry],
  )
  const wanted = [...entries.map((entry) => entry.value), ...restore]
  const current = await readMixValues(wanted)
  entries.forEach((entry, i) =>
    rememberBefore(entry, current[i] as MixParamValue, defaultKeys),
  )
  return wanted.filter(
    (value, i) => !sameValue(current[i] as MixParamValue, value.value),
  )
}
