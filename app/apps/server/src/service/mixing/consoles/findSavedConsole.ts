import { listSavedConsoles } from './listSavedConsoles'
import type { SavedConsole } from './types'
import { MixingInputError } from '../console/mixingErrors'

export function findSavedConsole(id: string): SavedConsole {
  const found = listSavedConsoles().find((c) => c.id === id)
  if (!found) throw new MixingInputError('No such console')
  return found
}
