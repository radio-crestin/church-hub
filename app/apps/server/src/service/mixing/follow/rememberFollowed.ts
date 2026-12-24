import { followedStamp, followedValues } from './followedValues'
import type { EffectiveMixValue } from './types'
import { mixValueKey } from '../changes/mixValueKey'
import type { TrackedResult } from '../changes/types'
import type { MixValue } from '../types'

const keyOf = ({ target, param }: MixValue) => mixValueKey(target, param)

/** After a follow step: the console has the effective mix, but for what wasn't written (`result`), which the next moment tries again. */
export function rememberFollowed(
  effective: Map<string, EffectiveMixValue>,
  changes: MixValue[],
  result: TrackedResult | null,
): void {
  const applied = new Set(result?.applied.map((c) => keyOf(c.change)))
  const missed = new Set(
    result?.failed
      ? changes.map(keyOf).filter((key) => !applied.has(key))
      : result?.skipped.map((c) => keyOf(c.change)),
  )
  followedValues.clear()
  for (const [key, entry] of effective) {
    if (!missed.has(key)) followedValues.set(key, followedStamp(entry))
  }
}
