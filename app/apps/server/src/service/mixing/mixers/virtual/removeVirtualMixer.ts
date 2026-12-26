import { randomUUID } from 'node:crypto'

import { findVirtualMixer } from './findVirtualMixer'
import { switchOffMixer } from './switchOffMixer'
import { applyMixerTracked } from '../changes/applyMixerTracked'
import { mixerTarget } from '../changes/mixerTarget'
import type { MixerWriter } from '../changes/types'
import { virtualTag } from '../consoleTag'

/** Removes a virtual mixer with its mix and configurations, switched off first; one undo brings all of it back. */
export async function removeVirtualMixer(
  id: string,
  writer: MixerWriter,
): Promise<{ groupId: string }> {
  const mixer = findVirtualMixer(id)
  const groupId = randomUUID()
  await switchOffMixer(id, writer, groupId)
  await applyMixerTracked({
    ...writer,
    groupId,
    changes: [
      { target: mixerTarget(virtualTag(mixer)), param: 'saved', value: '' },
    ],
  })
  return { groupId }
}
