import { monitorClaims } from './monitorClaims'
import { soloLoopClaim } from './soloLoopClaim'
import { slotContext } from '../../hostfx/slots/slotContext'
import type { PlanContext } from '../../hostfx/types'
import { recordingClaims } from '../../routing/recordingClaims'
import type { RoutingSnapshot } from '../../routing/types'

/** What a monitor's plan must respect: every Host FX slot, the other monitors, the solo loop, Recordings, the preacher's channel. */
export function monitorContext(
  consoleId: string,
  mixKey: string,
  snapshot: RoutingSnapshot,
): PlanContext {
  const loop = soloLoopClaim(snapshot)
  return slotContext(consoleId, `monitor:${mixKey}`, [
    ...monitorClaims(consoleId, mixKey),
    ...recordingClaims(consoleId, snapshot),
    ...(loop ? [loop] : []),
  ])
}
