import { activeConsoleId } from './activeConsoleId'
import { readConsoleRouting } from './readConsoleRouting'
import { slotContext } from './slotContext'
import { hostFxExtraAddresses } from '../plan/hostFxExtraAddresses'
import { planHostFxRouting } from '../plan/planHostFxRouting'
import { slotIdFor } from '../plan/stripNames'
import type { HostFxPlan, HostFxRequest } from '../types'

/** A slot's routing planned on the connected console as it is now: nothing is written. */
export async function planHostFxSlot(
  request: HostFxRequest,
  slotId: string = slotIdFor(request.name),
): Promise<HostFxPlan & { consoleId: string }> {
  const consoleId = activeConsoleId()
  const snapshot = await readConsoleRouting((kind) =>
    hostFxExtraAddresses(kind, request),
  )
  const plan = planHostFxRouting(
    snapshot,
    request,
    slotId,
    slotContext(consoleId, slotId),
  )
  return { ...plan, consoleId }
}
