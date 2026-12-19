import { deleteRoutingRestore } from './deleteRoutingRestore'
import { ownerOf } from './ownerOf'
import type { RoutingRestore } from './types'
import { upsertRoutingRestore } from './upsertRoutingRestore'

/**
 * Moves an address out of another owner's restore point (one that ended and couldn't put it back), answering the
 * value it saved: the console's own, from before Church Hub touched it. The point goes when nothing is left in it.
 */
export function takeOverAddress(
  point: RoutingRestore,
  address: string,
): string | number {
  const { [address]: value, ...rest } = point.before
  point.before = rest
  if (Object.keys(rest).length === 0) {
    deleteRoutingRestore(point.consoleId, ownerOf(point))
  } else {
    upsertRoutingRestore(point)
  }
  return value as string | number
}
