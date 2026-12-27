import { randomUUID } from 'node:crypto'

import { type MixPlace, mixPlace, placeMixes } from './mixInObs'
import type { BroadcastWriter } from '../../../broadcast/changes/types'
import { isVirtualMixer } from '../../../mixers/virtual/isVirtualMixer'
import { playingMixerId } from '../../../mixers/virtual/playingMixerId'

/**
 * Takes the mix out of OBS and stops its mixer, unless `before` says that this one, or the one it took over from,
 * already played outside OBS: that one plays on, where it did.
 */
export async function takeMixOut(
  writer: BroadcastWriter,
  before?: MixPlace,
): Promise<void> {
  const mixerId = playingMixerId()
  if (mixPlace(mixerId).target !== 'obs') return
  const playsOn =
    before?.enabled &&
    before.target !== 'obs' &&
    isVirtualMixer(before.mixerId)
      ? [before]
      : []
  const stops =
    playsOn[0]?.mixerId === mixerId
      ? []
      : [{ mixerId, enabled: false, target: 'none' as const }]
  await placeMixes([...stops, ...playsOn], writer, randomUUID())
}
