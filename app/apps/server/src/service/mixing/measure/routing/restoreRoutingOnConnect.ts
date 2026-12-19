import { restorePendingRouting } from './restorePendingRouting'
import { mixingLogger } from '../../logger'
import { onMixingEvent } from '../../mixingEvents'
import { getActiveConsole } from '../../tools/getActiveConsole'
import { runningMeasurement } from '../sweep/measurementLocks'

let started = false

/**
 * Each time a console connects (at start-up, after it was lost, or chosen
 * again), puts back the test routing a measurement left on it, unless a
 * measurement still runs there: that routing is its own, put back when its
 * sweep ends.
 */
export function restoreRoutingOnConnect(): void {
  if (started) return
  started = true
  onMixingEvent((event) => {
    if (event.type !== 'status' || event.status.state !== 'connected') return
    if (runningMeasurement(getActiveConsole().console?.id ?? '')) return
    restorePendingRouting().catch((error: unknown) =>
      mixingLogger.error('Putting back a measurement routing failed', {
        error: String(error),
      }),
    )
  })
}
