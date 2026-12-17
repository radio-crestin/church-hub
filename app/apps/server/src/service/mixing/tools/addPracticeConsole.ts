import { rememberConsole } from '../consoles/rememberConsole'
import type { SavedConsole } from '../consoles/types'

/** Saves the practice mixer (an offline X32 that takes every change). AI Mixing: device_add_software_mixer. */
export function addPracticeConsole(): SavedConsole {
  return rememberConsole({ kind: 'practice', host: 'practice', port: 0 })
}
