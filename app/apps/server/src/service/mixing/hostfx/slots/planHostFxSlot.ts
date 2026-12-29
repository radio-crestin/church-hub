import { activeConsoleId } from './activeConsoleId'
import { readConsoleRouting } from './readConsoleRouting'
import { slotContext } from './slotContext'
import { requireMixerFeature } from '../../family/requireMixerFeature'
import { monitorClaims } from '../../monitor/routing/monitorClaims'
import { soloLoopClaim } from '../../monitor/routing/soloLoopClaim'
import { soloLoopConflicts } from '../../monitor/routing/soloLoopConflicts'
import { recordingClaims } from '../../routing/recordingClaims'
import { hostFxExtraAddresses } from '../plan/hostFxExtraAddresses'
import { planHostFxRouting } from '../plan/planHostFxRouting'
import { slotIdFor } from '../plan/stripNames'
import type { HostFxPlan, HostFxRequest } from '../types'

/**
 * A slot's routing planned on the connected console as it is now: nothing is
 * written. It plans around the console's other slots, its monitors (CH-293),
 * Recordings (a recording's sends, a playback's returns: CH-292) and the solo
 * loop Listen hears; what the solo loop's guard would refuse is
 * a conflict, in the guard's own (English) words.
 */
export async function planHostFxSlot(
  request: HostFxRequest,
  slotId: string = slotIdFor(request.name),
): Promise<HostFxPlan & { consoleId: string }> {
  requireMixerFeature('hostFx')
  const consoleId = activeConsoleId()
  const snapshot = await readConsoleRouting((kind) =>
    hostFxExtraAddresses(kind, request),
  )
  const loop = soloLoopClaim(snapshot)
  const plan = planHostFxRouting(
    snapshot,
    request,
    slotId,
    slotContext(consoleId, slotId, [
      ...monitorClaims(consoleId),
      ...recordingClaims(consoleId, snapshot),
      ...(loop ? [loop] : []),
    ]),
  )
  const refused = await soloLoopConflicts(plan.changes)
  return { ...plan, conflicts: [...plan.conflicts, ...refused], consoleId }
}
