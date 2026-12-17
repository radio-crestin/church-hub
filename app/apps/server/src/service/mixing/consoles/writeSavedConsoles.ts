import { SAVED_CONSOLES_KEY } from './listSavedConsoles'
import type { SavedConsole } from './types'
import { upsertSetting } from '../../settings'
import { emitMixingEvent } from '../mixingEvents'

export function writeSavedConsoles(consoles: SavedConsole[]): void {
  const result = upsertSetting('app_settings', {
    key: SAVED_CONSOLES_KEY,
    value: JSON.stringify(consoles),
  })
  if (!result.success) {
    throw new Error(`Saving the consoles failed: ${result.error}`)
  }
  emitMixingEvent({ type: 'consoles' })
}
