import type { SavedConsole } from './types'
import { getSetting } from '../../settings'

/** This computer's consoles (app_settings, never synced: a LAN address is one PC's). */
export const SAVED_CONSOLES_KEY = 'mixing_consoles'

/** The consoles this computer knows, in the order they were added. */
export function listSavedConsoles(): SavedConsole[] {
  const value = getSetting('app_settings', SAVED_CONSOLES_KEY)?.value
  return value ? (JSON.parse(value) as SavedConsole[]) : []
}
