import type { MixerTag } from './types'
import { getActiveConsole } from '../tools/getActiveConsole'

/** The chosen console as a mixer: where changes go when none is named; null with none chosen. */
export function activeMixer(): MixerTag | null {
  const chosen = getActiveConsole().console
  return chosen ? { kind: 'console', id: chosen.id, name: chosen.name } : null
}
