import { refuseDuringRingOut } from './refuseDuringRingOut'
import { MixingConflictError } from '../../console/mixingErrors'
import { requireMixerFeature } from '../../family/requireMixerFeature'
import { refuseDuringService } from '../../measure/live/refuseDuringService'
import { runningMeasurement } from '../../measure/sweep/measurementLocks'
import { text } from '../../planText/planText'
import { currentConsole } from '../../recordings/currentConsole'
import { routingBusyError } from '../../routing/routingBusyError'
import { routingHolders } from '../../routing/routingHolders'

/**
 * Why a ring-out can't start now: never while a service is live (it gets loud), nor while a recording or a playback
 * holds the console, a measurement sweeps or another ring-out raises.
 */
export async function refuseRingOutNow(): Promise<void> {
  requireMixerFeature('roomMeasurement')
  await refuseDuringService('A ring-out', null)
  refuseDuringRingOut('Another ring-out')
  const { key, device } = currentConsole()
  const holder = routingHolders.get(key)
  if (holder) throw routingBusyError(holder)
  const measuring = runningMeasurement(device.consoleId ?? '')
  if (measuring) {
    throw new MixingConflictError(
      `A measurement is running (${measuring.measurementId}): wait for it to finish`,
      text('ringout.measuring'),
    )
  }
}
