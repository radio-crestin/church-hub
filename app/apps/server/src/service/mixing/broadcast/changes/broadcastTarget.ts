import { virtualTag } from '../../mixers/consoleTag'
import { VIRTUAL_MIXER_ID } from '../../mixers/types'
import { readVirtualMixers } from '../../mixers/virtual/store/readVirtualMixers'
import type { BroadcastTarget } from '../../types'
import type { Located } from '../config/nodeOf'

/** What the change log calls a virtual mixer: its name, as it is shown everywhere else. */
function mixLabel(mixerId: string): string {
  const mixer = readVirtualMixers().mixers.find(({ id }) => id === mixerId)
  return mixer ? virtualTag(mixer).name : 'Virtual mixer'
}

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
  const mix = mixLabel(mixerId)
  if (!at) return { ...target, node: 'mix', label: mix }
  const named = at.node === 'master' ? {} : { name: at.name }
  return {
    ...target,
    node: at.node,
    ...named,
    ...(insert && { insert }),
    label: [mix, at.name, insert].filter(Boolean).join(' · '),
  }
}
