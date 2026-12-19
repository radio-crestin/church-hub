import { consoleValue } from './consoleValue'
import type { LayerValue, MixState } from '../types'

/** The same settings with what the mixer has now, where it is known (sends keep theirs). */
export function withConsoleValues(
  values: LayerValue[],
  mix: MixState | undefined,
): LayerValue[] {
  return values.map((value) => {
    const now = consoleValue(value, mix)
    return now === null ? value : ({ ...value, value: now } as LayerValue)
  })
}
