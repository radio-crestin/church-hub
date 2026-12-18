import { routingHolders } from './routingHolders'
import type { RestoreOwner } from './types'

/** The owner is done (stopped, failed to start): its console's routing is free. */
export function releaseRouting(owner: RestoreOwner): void {
  for (const [console, held] of routingHolders) {
    if (held.kind === owner.kind && held.id === owner.id) {
      routingHolders.delete(console)
    }
  }
}
