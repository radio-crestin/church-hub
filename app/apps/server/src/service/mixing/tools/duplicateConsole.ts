import { findSavedConsole } from '../consoles/findSavedConsole'
import type { SavedConsole } from '../consoles/types'
import { upsertSavedConsole } from '../consoles/upsertSavedConsole'

/** Saves a copy of a console under a new name (another room's identical desk). AI Mixing: device_duplicate. */
export function duplicateConsole(id: string, name: string): SavedConsole {
  const { id: _, ...source } = findSavedConsole(id)
  return upsertSavedConsole({ ...source, name })
}
