import { claimedAddresses } from './claimedAddresses'
import { routingClaims } from './routingClaims'
import type { RoutingSnapshot } from './types'
import type { PlanText } from '../planText/planText'

/**
 * Addresses a recording's routing plan never writes, and who holds each: the USB sends and routing a Host FX slot, a
 * monitor or the solo loop keeps on this console.
 */
export function reservedAddresses(
  consoleId: string,
  snapshot: RoutingSnapshot,
): ReadonlyMap<string, PlanText> {
  return claimedAddresses(routingClaims(consoleId, snapshot), snapshot.kind)
}
