import type { SavedConsole } from '../consoles/types'
import { upsertSavedConsole } from '../consoles/upsertSavedConsole'
import type { ConsoleAddress } from '../types'

/** Saves a console by its address, without connecting it. AI Mixing: device_add. */
export function addConsole(
  input: ConsoleAddress & { name?: string },
): SavedConsole {
  return upsertSavedConsole(input)
}
