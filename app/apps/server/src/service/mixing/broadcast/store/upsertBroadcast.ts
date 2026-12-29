import { broadcastKey, readBroadcast } from './readBroadcast'
import { upsertSetting } from '../../../settings'
import { playingMixerId } from '../../mixers/virtual/playingMixerId'
import { emitMixingEvent } from '../../mixingEvents'
import type { BroadcastSaved } from '../types'

/** Saves a mix's setup and live state (each as given, the other as saved), and tells the Mixing pages. */
export function upsertBroadcast(
  change: Partial<BroadcastSaved>,
  mixerId = playingMixerId(),
): BroadcastSaved {
  const next = { ...readBroadcast(mixerId), ...change }
  const result = upsertSetting('app_settings', {
    key: broadcastKey(mixerId),
    value: JSON.stringify(next),
  })
  if (!result.success) {
    throw new Error(`Saving the broadcast mix failed: ${result.error}`)
  }
  emitMixingEvent({ type: 'broadcast' })
  return next
}
