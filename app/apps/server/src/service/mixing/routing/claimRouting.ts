import { routingBusyError } from './routingBusyError'
import { routingHolders } from './routingHolders'
import type { RoutingHolder } from './types'

/**
 * Takes a console's routing for a recording or the playback until releaseRouting, or refuses naming what holds it:
 * one owner per console (their routing changes must not cross), one recording and one playback in this server.
 */
export function claimRouting(consoleId: string, holder: RoutingHolder): void {
  for (const [console, held] of routingHolders) {
    if (console === consoleId || held.kind === holder.kind) {
      throw routingBusyError(held)
    }
  }
  routingHolders.set(consoleId, holder)
}
