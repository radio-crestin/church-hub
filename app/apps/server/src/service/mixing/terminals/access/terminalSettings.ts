import { getSetting } from '../../../settings'

/** This PC's setting (app_settings, never synced). */
export const TERMINAL_SETTINGS_KEY = 'mixing_terminals'

/** Who may reach the terminals beyond this computer (Settings › Mixing › AI agents). */
export interface TerminalSettings {
  /** Watching, starting and typing from another device (a phone, the tunnel); off until an administrator turns it on here: on the church's network the sign-in isn't encrypted. */
  otherDevices: boolean
}

export function readTerminalSettings(): TerminalSettings {
  const value = getSetting('app_settings', TERMINAL_SETTINGS_KEY)?.value
  const saved = value ? (JSON.parse(value) as Partial<TerminalSettings>) : {}
  return { otherDevices: saved.otherDevices === true }
}
