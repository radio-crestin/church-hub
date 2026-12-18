import type { RoutingSnapshot } from './types'
import { slotContext } from '../hostfx/slots/slotContext'
import type { SlotClaim } from '../hostfx/types'
import { monitorClaims } from '../monitor/routing/monitorClaims'
import { soloLoopClaim } from '../monitor/routing/soloLoopClaim'

/** What other holders keep on a console, which Recordings never changes: Host FX slots, monitors, the solo loop. */
export function routingClaims(
  consoleId: string,
  snapshot: RoutingSnapshot,
): SlotClaim[] {
  const loop = soloLoopClaim(snapshot)
  return (
    slotContext(consoleId, '', [
      ...monitorClaims(consoleId),
      ...(loop ? [loop] : []),
    ]).otherSlots ?? []
  )
}
