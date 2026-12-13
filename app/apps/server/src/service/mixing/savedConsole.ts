import type { ConsoleAddress } from './types'
import { deleteSetting, getSetting, upsertSetting } from '../settings'

/** This computer's console (app_settings, never synced: a LAN address is one PC's). */
const KEY = 'mixing_console'

export function getSavedConsole(): ConsoleAddress | null {
  const value = getSetting('app_settings', KEY)?.value
  return value ? (JSON.parse(value) as ConsoleAddress) : null
}

export function saveConsole(address: ConsoleAddress): void {
  const result = upsertSetting('app_settings', {
    key: KEY,
    value: JSON.stringify(address),
  })
  if (!result.success)
    throw new Error(`Saving the mixer failed: ${result.error}`)
}

export function forgetConsole(): void {
  deleteSetting('app_settings', KEY)
}
