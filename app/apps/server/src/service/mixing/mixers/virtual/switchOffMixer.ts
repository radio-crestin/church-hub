import { applyBroadcastTracked } from '../../broadcast/changes/applyBroadcastTracked'
import { broadcastTarget } from '../../broadcast/changes/broadcastTarget'
import type { BroadcastWriter } from '../../broadcast/changes/types'
import { readBroadcast } from '../../broadcast/store/readBroadcast'

/** Stops a virtual mixer that is switched on, logged in `groupId`; refused to an agent while it is on air. */
export async function switchOffMixer(
  mixerId: string,
  writer: BroadcastWriter,
  groupId: string,
): Promise<void> {
  if (!readBroadcast(mixerId).live.enabled) return
  await applyBroadcastTracked({
    ...writer,
    groupId,
    changes: [
      { target: broadcastTarget(mixerId), param: 'enabled', value: false },
    ],
  })
}
