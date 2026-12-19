import type { BroadcastTarget } from '../../types'
import type { Located } from '../config/nodeOf'

/** The whole mix, a node of it, or one insert of a node's chain, as the change log names it. */
export function broadcastTarget(
  at?: Located,
  insert?: string,
): BroadcastTarget {
  if (!at) return { kind: 'broadcast', node: 'mix', label: 'Broadcast mix' }
  const named = at.node === 'master' ? {} : { name: at.name }
  return {
    kind: 'broadcast',
    node: at.node,
    ...named,
    ...(insert && { insert }),
    label: ['Broadcast', at.name, insert].filter(Boolean).join(' · '),
  }
}
