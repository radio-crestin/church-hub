import { routingHolders } from './routingHolders'
import type { RestoreOwner, RoutingHolder } from './types'

/** The running owner of a restore point, or null when it isn't running (it ended, or an earlier run left it). */
export function routingHolder(owner: RestoreOwner): RoutingHolder | null {
  for (const held of routingHolders.values()) {
    if (held.kind === owner.kind && held.id === owner.id) return held
  }
  return null
}
