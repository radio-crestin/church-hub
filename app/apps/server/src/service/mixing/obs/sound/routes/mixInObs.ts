import { applyBroadcastNow } from '../../../broadcast/changes/applyBroadcastTracked'
import { broadcastTarget } from '../../../broadcast/changes/broadcastTarget'
import { inBroadcastTurn } from '../../../broadcast/changes/inBroadcastTurn'
import type {
  BroadcastValue,
  BroadcastWriter,
} from '../../../broadcast/changes/types'
import { readBroadcast } from '../../../broadcast/store/readBroadcast'
import type { OutputTarget } from '../../../broadcast/types'

/** A virtual mixer on or off, and where its sound goes. */
export interface MixPlace {
  mixerId: string
  enabled: boolean
  target: OutputTarget
}

/** How a virtual mixer is now, to put it back so. */
export function mixPlace(mixerId: string): MixPlace {
  const { config, live } = readBroadcast(mixerId)
  return { mixerId, enabled: live.enabled, target: config.output.target }
}

/**
 * What differs from how the mixer is now, and only that. One that is switched on says where it goes, whatever it had:
 * it would get the output of the mixer it takes over from.
 */
function changesTo({ mixerId, enabled, target }: MixPlace): BroadcastValue[] {
  const { output } = readBroadcast(mixerId).config
  const now = mixPlace(mixerId)
  const at = broadcastTarget(mixerId)
  const starts = enabled && !now.enabled
  return [
    ...(now.target === target && !starts
      ? []
      : [
          {
            target: at,
            param: 'output',
            value: JSON.stringify({ ...output, target }),
          },
        ]),
    ...(now.enabled === enabled
      ? []
      : [{ target: at, param: 'enabled', value: enabled }]),
  ]
}

/** Puts virtual mixers so, together and in the group `groupId`: one undo in Changes. */
export function placeMixes(
  places: MixPlace[],
  writer: BroadcastWriter,
  groupId: string,
): Promise<void> {
  return inBroadcastTurn(async () => {
    const changes = places.flatMap(changesTo)
    if (changes.length === 0) return
    await applyBroadcastNow({
      ...writer,
      groupId,
      switchesObs: true,
      changes,
    })
  })
}
