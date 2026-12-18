import { monitorClaims } from './monitorClaims'
import { soloLoopClaim } from './soloLoopClaim'
import { slotContext } from '../../hostfx/slots/slotContext'
import type { PlanContext } from '../../hostfx/types'
import type { RoutingSnapshot } from '../../routing/types'

/** What a monitor's plan must respect: every Host FX slot, the other monitors, the solo loop, the preacher's channel. */
export function monitorContext(
  consoleId: string,
  mixKey: string,
  snapshot: RoutingSnapshot,
): PlanContext {
  const context = slotContext(consoleId, `monitor:${mixKey}`)
  const loop = soloLoopClaim(snapshot)
  return {
    ...context,
    otherSlots: [
      ...(context.otherSlots ?? []),
      ...monitorClaims(consoleId, mixKey),
      ...(loop ? [loop] : []),
    ],
  }
}
