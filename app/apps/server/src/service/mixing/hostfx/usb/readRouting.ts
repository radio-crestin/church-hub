import { connectedSession } from '../../console/consoleConnection'
import { currentValue } from '../../console/currentValue'
import { parameterMeta } from '../../console/consoleParameters'
import { mixingLogger } from '../../logger'
import type { RoutingSnapshot } from '../types'
import { routingKindOf } from './routingKindOf'

/**
 * Reads the given addresses from the connected console into a snapshot, as
 * the console reports them. An address this console doesn't have (an older
 * X Air firmware's send node) or that doesn't answer is left out: the
 * planner reads a missing value as unknown.
 */
export async function readRouting(addresses: string[]): Promise<RoutingSnapshot> {
  const session = connectedSession()
  const kind = routingKindOf(session.address.kind)
  const values: RoutingSnapshot['values'] = {}
  for (const address of addresses) {
    if (!parameterMeta(session.address.kind, address)) continue
    try {
      values[address] = await currentValue(session, address)
    } catch (error) {
      mixingLogger.warn('Host FX: a routing value did not answer', {
        address,
        error: String(error),
      })
    }
  }
  return { kind, values }
}
