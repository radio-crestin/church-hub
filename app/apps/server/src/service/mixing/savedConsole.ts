import { rememberConsole } from './consoles/rememberConsole'
import type { ConsoleAddress } from './types'
import { deleteSetting, getSetting, upsertSetting } from '../settings'

/** The console this computer connects at start (app_settings, never synced: a LAN address is one PC's). */
const KEY = 'mixing_console'

/** The console connected at start; `id` names which saved console it is (two may share an address). */
export interface ChosenConsole extends ConsoleAddress {
  id?: string
}

export function getSavedConsole(): ChosenConsole | null {
  const value = getSetting('app_settings', KEY)?.value
  return value ? (JSON.parse(value) as ChosenConsole) : null
}

/** Connects this console at start from now on, and keeps it in the saved consoles. */
export function saveConsole(
  address: ConsoleAddress,
  id: string = rememberConsole(address).id,
): void {
  const chosen: ChosenConsole = { ...address, id }
  const result = upsertSetting('app_settings', {
    key: KEY,
    value: JSON.stringify(chosen),
  })
  if (!result.success)
    throw new Error(`Saving the mixer failed: ${result.error}`)
}

/** No console at start: the saved consoles stay. */
export function forgetConsole(): void {
  deleteSetting('app_settings', KEY)
}
