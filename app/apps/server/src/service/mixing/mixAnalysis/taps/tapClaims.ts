import { broadcastClaim } from '../../broadcast/engine/broadcastClaim'
import { slotContext } from '../../hostfx/slots/slotContext'
import type { SlotClaim } from '../../hostfx/types'
import { monitorClaims } from '../../monitor/routing/monitorClaims'
import { soloLoopClaim } from '../../monitor/routing/soloLoopClaim'
import { recordingClaims } from '../../routing/recordingClaims'
import type { RoutingSnapshot } from '../../routing/types'

/**
 * What a capture at a tap point must leave as it is: every Host FX slot, monitor, the solo loop Listen hears, the
 * sends the running virtual mixer plays, and routing another owner changed and has yet to put back. Its own leftover (a capture an earlier run didn't put back)
 * isn't: the capture takes it over and puts it back at its end.
 */
export function tapClaims(
  consoleId: string,
  snapshot: RoutingSnapshot,
): SlotClaim[] {
  const loop = soloLoopClaim(snapshot)
  const virtual = broadcastClaim(snapshot)
  return (
    slotContext(consoleId, '', [
      ...monitorClaims(consoleId),
      ...recordingClaims(consoleId, snapshot).filter(
        (claim) => !claim.slotId.startsWith('listening:'),
      ),
      ...(loop ? [loop] : []),
      ...(virtual ? [virtual] : []),
    ]).otherSlots ?? []
  )
}
