import { withConsoleValues } from './withConsoleValues'
import type { MixLayer, MixState, MixValue } from '../types'

/**
 * What a new override starts from: what the mixer has now that the default
 * mix sets otherwise, so setting the mixer for a song and then adding the
 * song's override keeps just those moves. Empty without a default.
 */
export function startingValues(
  defaultMix: MixLayer | undefined,
  mix: MixState | undefined,
): MixValue[] {
  if (!defaultMix) return []
  const now = withConsoleValues(defaultMix.values, mix)
  return now.filter(
    (value, index) => value.value !== defaultMix.values[index]?.value,
  )
}
