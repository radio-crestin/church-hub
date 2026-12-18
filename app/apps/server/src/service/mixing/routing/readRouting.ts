import { routingAddresses } from './routingAddresses'
import { routingKindOf } from './routingKindOf'
import type { RoutingSnapshot } from './types'
import type { ConsoleSession } from '../console/consoleSession'
import { readConsoleValues } from '../console/readStripValues'

/** The console's USB routing, in one scene read of the nodes that hold it. */
export async function readRouting(
  session: ConsoleSession,
): Promise<RoutingSnapshot> {
  const kind = routingKindOf(session.address.kind)
  const values = await readConsoleValues(
    session.driver,
    session.address.kind,
    routingAddresses(kind),
  )
  return {
    kind,
    readAt: new Date().toISOString(),
    values: Object.fromEntries(values),
  }
}
