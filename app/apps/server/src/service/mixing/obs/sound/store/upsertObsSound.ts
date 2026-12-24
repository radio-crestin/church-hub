import { OBS_SOUND_KEY, readObsSound } from './readObsSound'
import { upsertSetting } from '../../../../settings'
import { emitMixingEvent } from '../../../mixingEvents'
import type { ObsSoundSaved } from '../types'

/** Saves what is given, every other field kept as it is, and tells the open pages. */
export function upsertObsSound(change: Partial<ObsSoundSaved>): void {
  const result = upsertSetting('app_settings', {
    key: OBS_SOUND_KEY,
    value: JSON.stringify({ ...readObsSound(), ...change }),
  })
  if (!result.success) {
    throw new Error(`Saving OBS's sound failed: ${result.error}`)
  }
  emitMixingEvent({ type: 'broadcast' })
}
