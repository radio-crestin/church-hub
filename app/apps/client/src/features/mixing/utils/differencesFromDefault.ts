import { withConsoleValues } from './withConsoleValues'
import type { MixLayer, MixState, MixValue } from '../types'

/** What the mixer has now that the default mix sets otherwise. */
export function differencesFromDefault(
  defaultMix: MixLayer | undefined,
  mix: MixState | undefined,
): MixValue[] {
  if (!defaultMix) return []
  return withConsoleValues(defaultMix.values, mix).filter(
    (value, index) => value.value !== defaultMix.values[index]?.value,
  )
}
