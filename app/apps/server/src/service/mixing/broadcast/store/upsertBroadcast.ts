import { BROADCAST_KEY, readBroadcast } from './readBroadcast'
import { upsertSetting } from '../../../settings'
import { emitMixingEvent } from '../../mixingEvents'
import type { BroadcastSaved } from '../types'

/** Saves the broadcast mix's setup and live state (each as given, the other as saved), and tells the Mixing pages. */
export function upsertBroadcast(
  change: Partial<BroadcastSaved>,
): BroadcastSaved {
  const next = { ...readBroadcast(), ...change }
  const result = upsertSetting('app_settings', {
    key: BROADCAST_KEY,
    value: JSON.stringify(next),
  })
  if (!result.success) {
    throw new Error(`Saving the broadcast mix failed: ${result.error}`)
  }
  emitMixingEvent({ type: 'broadcast' })
  return next
}
