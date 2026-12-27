import { listSavedConsoles } from './listSavedConsoles'
import type { SavedConsole } from './types'
import { writeSavedConsoles } from './writeSavedConsoles'

/** Brings a removed console back under its id, so its scenes, memory and room are its own again. It isn't connected. */
export function restoreSavedConsole(saved: SavedConsole): void {
  const others = listSavedConsoles().filter((c) => c.id !== saved.id)
  writeSavedConsoles([...others, saved])
}
