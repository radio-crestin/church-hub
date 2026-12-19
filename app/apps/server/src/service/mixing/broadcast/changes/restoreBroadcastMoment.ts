import { applyBroadcastNow } from './applyBroadcastTracked'
import { inBroadcastTurn } from './inBroadcastTurn'
import type { BroadcastValue, BroadcastWriter } from './types'
import type { TrackedResult } from '../../changes/types'
import type { MixDiffEntry } from '../../scenes/types'

/**
 * Puts the broadcast mix back where it was at a moment, from what changed since (netChanges, each value before its
 * first change): newest first, so where one value changed under another (a parameter, then the whole chain) the
 * earliest is what stays. Logged with `writer` in `groupId`; null when nothing of the broadcast mix changed since.
 */
export function restoreBroadcastMoment(
  entries: MixDiffEntry[],
  writer: BroadcastWriter,
  groupId: string,
): Promise<TrackedResult | null> {
  const back = entries
    .filter((e) => e.target.kind === 'broadcast' && e.before !== null)
    .reverse()
    .map((e) => ({ target: e.target, param: e.param, value: e.before }))
  if (back.length === 0) return Promise.resolve(null)
  return inBroadcastTurn(() =>
    applyBroadcastNow({
      ...writer,
      groupId,
      changes: back as BroadcastValue[],
    }),
  )
}
