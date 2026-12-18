import type { RestoreOwner, RoutingRestore } from './types'

/** A restore point's owner. */
export function ownerOf(point: RoutingRestore): RestoreOwner {
  return { kind: point.owner, id: point.ownerId }
}
