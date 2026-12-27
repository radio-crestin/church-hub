import { randomUUID } from 'node:crypto'

import { type MixPlace, mixPlace, placeMixes } from './mixInObs'
import type { BroadcastWriter } from '../../../broadcast/changes/types'
import { isVirtualMixer } from '../../../mixers/virtual/isVirtualMixer'
import { readVirtualMixers } from '../../../mixers/virtual/store/readVirtualMixers'

/** The mixer that played outside OBS before OBS got one, where that is known and it is still there. */
const playedOn = (before?: MixPlace): MixPlace | null =>
  before?.enabled && before.target !== 'obs' && isVirtualMixer(before.mixerId)
    ? before
    : null

/**
 * Takes the mix out of OBS: its mixer stops, and the one that played outside OBS `before` plays on where it did. No
 * other mixer stays set to go to OBS either: switched on some day, it would be back there.
 */
export async function takeMixOut(
  writer: BroadcastWriter,
  before?: MixPlace,
): Promise<void> {
  const inObs = readVirtualMixers()
    .mixers.map(({ id }) => mixPlace(id))
    .filter(({ target }) => target === 'obs')
  const again = inObs.some(({ enabled }) => enabled) ? playedOn(before) : null
  const stops: MixPlace[] = inObs
    .filter(({ mixerId }) => mixerId !== again?.mixerId)
    .map(({ mixerId }) => ({ mixerId, enabled: false, target: 'none' }))
  await placeMixes([...stops, ...(again ? [again] : [])], writer, randomUUID())
}
