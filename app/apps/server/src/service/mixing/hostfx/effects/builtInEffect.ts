import { MixingInputError } from '../../console/mixingErrors'
import { EFFECTS_CATALOG } from '../catalog/effectsCatalog'
import type { BuiltInEffect } from '../catalog/types'

/** A built-in effect by id or name, or undefined. */
export function findBuiltInEffect(wanted: string): BuiltInEffect | undefined {
  const lower = wanted.trim().toLowerCase()
  return EFFECTS_CATALOG.find(
    (e) => e.id === lower || e.name.toLowerCase() === lower,
  )
}

/** A built-in effect by id or name; the error lists them. */
export function builtInEffect(wanted: string): BuiltInEffect {
  const effect = findBuiltInEffect(wanted)
  if (effect) return effect
  throw new MixingInputError(
    `No built-in effect "${wanted}". There are: ${EFFECTS_CATALOG.map((e) => e.id).join(', ')}`,
  )
}
