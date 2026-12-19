import { BUILT_IN_EQUIPMENT } from './builtInEquipment'
import type { MicProfile } from './types'

/** The built-in models' short names ("SM58", "B215D"), for tool descriptions: all, or the mics of one purpose. */
export function builtInModels(purpose?: MicProfile['purpose']): string[] {
  return BUILT_IN_EQUIPMENT.filter(
    (known) => !purpose || (known.kind === 'mic' && known.purpose === purpose),
  ).map((known) => known.model ?? known.name)
}
