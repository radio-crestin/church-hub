import type { MixChange } from '../types'

const isEffectType = (change: MixChange) =>
  change.change.target.kind === 'fx' && change.change.param === 'type'

/**
 * An effect slot's type before any other change: its parameters' values are
 * in the units of the effect the slot holds (X Air), and loading an effect
 * resets them to its defaults, so they go back only once the slot holds the
 * effect they were set on. The order is kept otherwise.
 */
export function effectTypesFirst(changes: MixChange[]): MixChange[] {
  return [
    ...changes.filter(isEffectType),
    ...changes.filter((change) => !isEffectType(change)),
  ]
}
