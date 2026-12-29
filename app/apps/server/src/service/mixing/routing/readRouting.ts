import { routingAddresses } from './routingAddresses'
import type { RoutingSnapshot } from './types'
import { wingSourceModes } from './wing/wingSource'
import type { ConsoleSession } from '../console/consoleSession'
import { readConsoleValues } from '../console/readStripValues'
import { mixerFamily } from '../family/mixerFamily'

/** The console's USB routing, in one scene read of the nodes that hold it. */
export async function readRouting(
  session: ConsoleSession,
): Promise<RoutingSnapshot> {
  const kind = mixerFamily(session.address.kind)
  const read = (addresses: string[]) =>
    readConsoleValues(session.driver, session.address.kind, addresses)
  const values = await read(routingAddresses(kind))
  if (kind === 'wing') {
    const modes = wingSourceModes(Object.fromEntries(values))
    for (const [address, mode] of await read(modes)) values.set(address, mode)
  }
  return {
    kind,
    readAt: new Date().toISOString(),
    values: Object.fromEntries(values),
  }
}
