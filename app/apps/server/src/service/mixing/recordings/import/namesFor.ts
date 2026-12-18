import type { ChannelNames, RoutingSnapshot } from '../../routing/types'
import { xairNamesOf } from '../../routing/xairNamesOf'

/** Channel names: the console's (by number) over the routing snapshot's own. */
export function namesFor(
  snapshot: RoutingSnapshot | null,
  channelNames: Record<string, string>,
): ChannelNames {
  const names: ChannelNames =
    snapshot?.kind === 'xair' ? xairNamesOf(snapshot) : {}
  for (const [k, v] of Object.entries(channelNames)) if (v) names[Number(k)] = v
  return names
}
