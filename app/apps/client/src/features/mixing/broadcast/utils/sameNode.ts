import type { BroadcastNode } from '../types'

/** Whether two nodes of the broadcast mix are the same strip or bus. */
export function sameNode(a: BroadcastNode, b: BroadcastNode): boolean {
  if (a.kind === 'master' || b.kind === 'master') return a.kind === b.kind
  return a.kind === b.kind && a.index === b.index
}
