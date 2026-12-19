import { ownerOf } from './ownerOf'
import { routingBusyError } from './routingBusyError'
import { routingHolder } from './routingHolder'
import type { RoutingRestore } from './types'

/** Refuses to put back or forget restore points while their owner runs: its own stop puts them back. */
export function refuseWhileOwnersRun(points: RoutingRestore[]): void {
  for (const point of points) {
    const running = routingHolder(ownerOf(point))
    if (running) throw routingBusyError(running)
  }
}
