import { mixingLogger } from '../../logger'
import { isWatchedByAnyone } from '../../meters/meterWatches'
import { broadcastRun } from '../engine/broadcastRun'
import { callBroadcast } from '../engine/callBroadcast'

/** Whether the running mix sends its meters now. */
let metering = false

/**
 * The broadcast mix sends its meters (every 50 ms) only while it runs and a
 * page watches the `broadcast` set; nothing flows otherwise. A mix that
 * stopped forgot: it starts with them off. A failed switch is logged, and
 * tried again on the next watch.
 */
export async function syncBroadcastMeters(): Promise<void> {
  const running = broadcastRun().running
  if (!running) {
    metering = false
    return
  }
  const wanted = isWatchedByAnyone('broadcast')
  if (wanted === metering) return
  metering = wanted
  await callBroadcast('meters', { on: wanted }).catch((error) => {
    metering = !wanted
    mixingLogger.warn('Broadcast mix: its meters could not be switched', {
      on: wanted,
      error: String(error),
    })
  })
}
