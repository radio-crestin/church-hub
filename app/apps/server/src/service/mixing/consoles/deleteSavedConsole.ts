import { listSavedConsoles } from './listSavedConsoles'
import { writeSavedConsoles } from './writeSavedConsoles'
import { MixingInputError } from '../console/mixingErrors'

/** Forgets a saved console; the connection, if it is this one, stays until disconnected. */
export function deleteSavedConsole(id: string): void {
  const consoles = listSavedConsoles()
  const kept = consoles.filter((c) => c.id !== id)
  if (kept.length === consoles.length) {
    throw new MixingInputError('No such console')
  }
  writeSavedConsoles(kept)
}
