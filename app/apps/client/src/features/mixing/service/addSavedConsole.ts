import { mixingRequest } from './mixingRequest'
import type { ConsoleAddress, SavedConsole } from '../types'

export type NewMixer = Pick<ConsoleAddress, 'kind'> &
  Partial<ConsoleAddress> & { name?: string }

/** Saves a mixer without connecting it; a second demo mixer is one of its own. */
export function addSavedConsole(mixer: NewMixer): Promise<SavedConsole> {
  return mixingRequest<SavedConsole>('consoles', mixer)
}
