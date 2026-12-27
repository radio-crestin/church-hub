import { shortMixerValue } from './shortMixerValue'
import type { MixChange } from '../../changes/types'

/** A change as a list shows it: see shortMixerValue. */
export function shortMixerChange(change: MixChange): MixChange {
  const short = (value: MixChange['after']) =>
    shortMixerValue(change.change, value)
  return {
    ...change,
    change: { ...change.change, value: short(change.change.value) ?? '' },
    before: short(change.before),
    after: short(change.after),
  }
}
