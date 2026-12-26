import { VIRTUAL_MIXER_ID } from '../../mixers/types'
import type { BroadcastTarget } from '../../types'
import type { Located } from '../config/nodeOf'

/**
 * The whole mix of virtual mixer `mixerId`, a node of it, or one insert of a node's chain, as the change log names it.
 * The ready-made mixer goes without its id, as in the changes logged while there was only one.
 */
export function broadcastTarget(
  mixerId: string,
  at?: Located,
  insert?: string,
): BroadcastTarget {
  const target = {
    kind: 'broadcast' as const,
    ...(mixerId !== VIRTUAL_MIXER_ID && { mixer: mixerId }),
  }
  if (!at) return { ...target, node: 'mix', label: 'Broadcast mix' }
  const named = at.node === 'master' ? {} : { name: at.name }
  return {
    ...target,
    node: at.node,
    ...named,
    ...(insert && { insert }),
    label: ['Broadcast', at.name, insert].filter(Boolean).join(' · '),
  }
}
