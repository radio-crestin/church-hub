import type { RoutingSnapshot } from '../../routing/types'
import { xairPatchOf } from '../../routing/xairPatchOf'

/** The analog socket (In N) an X Air channel takes, through the snapshot's patch; undefined when not known or not a socket. */
export function channelSocket(
  snapshot: RoutingSnapshot | null,
  channel: number,
): number | undefined {
  if (!snapshot || snapshot.kind !== 'xair' || channel > 16) return undefined
  const index = xairPatchOf(snapshot).get(channel)
  return index !== undefined && index <= 15 ? index + 1 : undefined
}
