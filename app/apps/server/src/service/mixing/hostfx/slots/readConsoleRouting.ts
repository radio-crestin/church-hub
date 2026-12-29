import { connectedSession } from '../../console/consoleConnection'
import { readConsoleValues } from '../../console/readStripValues'
import { mixerFamily } from '../../family/mixerFamily'
import { readRouting } from '../../routing/readRouting'
import type { RoutingSnapshot } from '../../routing/types'

/**
 * The connected console's USB routing (the routing reader's snapshot) plus
 * `extra` addresses the caller needs (names, output sources, a mute), as the
 * console has them now.
 */
export async function readConsoleRouting(
  extra: (kind: RoutingSnapshot['kind']) => string[],
): Promise<RoutingSnapshot> {
  const session = connectedSession()
  const snapshot = await readRouting(session)
  const kind = mixerFamily(session.address.kind)
  const values = await readConsoleValues(
    session.driver,
    session.address.kind,
    extra(kind),
  )
  return {
    ...snapshot,
    values: { ...snapshot.values, ...Object.fromEntries(values) },
  }
}
