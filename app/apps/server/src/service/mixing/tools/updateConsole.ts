import { findSavedConsole } from '../consoles/findSavedConsole'
import type { SavedConsole } from '../consoles/types'
import { upsertSavedConsole } from '../consoles/upsertSavedConsole'

/** Renames a saved console or changes its address. AI Mixing: device_update. */
export function updateConsole(
  id: string,
  edit: Partial<Omit<SavedConsole, 'id'>>,
): SavedConsole {
  return upsertSavedConsole({ ...findSavedConsole(id), ...edit, id })
}
