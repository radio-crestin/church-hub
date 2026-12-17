import { withConsoleValues } from './withConsoleValues'
import type { LayerValue, MixLayer, MixState } from '../types'

/** What the mixer has now that the default mix sets otherwise. */
export function differencesFromDefault(
  defaultMix: MixLayer | undefined,
  mix: MixState | undefined,
): LayerValue[] {
  if (!defaultMix) return []
  return withConsoleValues(defaultMix.values, mix).filter(
    (value, index) => value.value !== defaultMix.values[index]?.value,
  )
}
