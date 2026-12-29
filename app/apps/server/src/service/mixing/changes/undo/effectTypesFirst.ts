import type { MixChange } from '../types'

const isEffectType = (change: MixChange) =>
  change.change.target.kind === 'fx' && change.change.param === 'type'

/** A change that loaded another model into a WING's gate, compressor, EQ or tone filter: it reset the settings logged after it. */
const reloadedBy = (changes: MixChange[]) => {
  const loaded = new Set(changes.map((change) => change.resetOf))
  return (change: MixChange) => isEffectType(change) || loaded.has(change.id)
}

/**
 * An effect slot's type (and any other block's model) before any other change: its parameters' values are
 * in the units of the effect the slot holds (X Air), and loading an effect
 * resets them to its defaults, so they go back only once the slot holds the
 * effect they were set on. The order is kept otherwise.
 */
export function effectTypesFirst(changes: MixChange[]): MixChange[] {
  const loadsModel = reloadedBy(changes)
  return [
    ...changes.filter(loadsModel),
    ...changes.filter((change) => !loadsModel(change)),
  ]
}
