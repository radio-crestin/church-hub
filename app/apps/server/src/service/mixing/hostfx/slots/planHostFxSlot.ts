import { activeConsoleId } from './activeConsoleId'
import { readConsoleRouting } from './readConsoleRouting'
import { slotContext } from './slotContext'
import { recordingClaims } from '../../routing/recordingClaims'
import { hostFxExtraAddresses } from '../plan/hostFxExtraAddresses'
import { planHostFxRouting } from '../plan/planHostFxRouting'
import { slotIdFor } from '../plan/stripNames'
import type { HostFxPlan, HostFxRequest, SlotClaim } from '../types'

/**
 * A slot's routing planned on the connected console as it is now: nothing is
 * written. `claims`: what other holders (monitors) hold on the console.
 */
export async function planHostFxSlot(
  request: HostFxRequest,
  slotId: string = slotIdFor(request.name),
  claims: SlotClaim[] = [],
): Promise<HostFxPlan & { consoleId: string }> {
  const consoleId = activeConsoleId()
  const snapshot = await readConsoleRouting((kind) =>
    hostFxExtraAddresses(kind, request),
  )
  const plan = planHostFxRouting(
    snapshot,
    request,
    slotId,
    slotContext(consoleId, slotId, [
      ...claims,
      ...recordingClaims(consoleId, snapshot),
    ]),
  )
  return { ...plan, consoleId }
}
