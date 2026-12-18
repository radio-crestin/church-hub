import type { Setting } from './types'
import type { MixValue } from '../types'

/** Settings as mix values on the console's own addresses: applyTracked names each by its one name. */
export function toConsoleChanges(settings: Setting[]): MixValue[] {
  return settings.map(({ address, value }) => ({
    target: { kind: 'console' },
    param: address,
    value,
  }))
}
