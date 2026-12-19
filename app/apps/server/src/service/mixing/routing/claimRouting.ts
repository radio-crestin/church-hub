import { routingBusyError } from './routingBusyError'
import { routingHolders } from './routingHolders'
import type { RoutingHolder } from './types'
import { refuseDuringMeasurement } from '../measure/routing/refuseDuringMeasurement'
import { refuseDuringRingOut } from '../ringout/run/refuseDuringRingOut'

/** What a ring-out's refusal says can't start. */
const STARTING: Record<RoutingHolder['kind'], string> = {
  recording: 'A recording',
  playback: 'A playback',
  listening: 'A capture at a tap point',
}

/**
 * Takes a console's routing for a recording, the playback or a capture at a tap point until releaseRouting, or
 * refuses naming what holds it: one owner per console (their routing changes must not cross), one of each kind in
 * this server, and none while a measurement runs on the console (refuseDuringMeasurement) or a ring-out raises the
 * gain.
 */
export function claimRouting(consoleId: string, holder: RoutingHolder): void {
  refuseDuringMeasurement(consoleId)
  refuseDuringRingOut(STARTING[holder.kind])
  for (const [console, held] of routingHolders) {
    if (console === consoleId || held.kind === holder.kind) {
      throw routingBusyError(held)
    }
  }
  routingHolders.set(consoleId, holder)
}
