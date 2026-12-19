import { applyHostFxTracked } from './applyHostFxTracked'
import type { HostFxValue, HostFxWriter } from './types'
import type { TrackedResult } from '../../changes/types'
import { activeMixer } from '../../mixers/activeMixer'
import type { MixDiffEntry } from '../../scenes/types'

/**
 * Puts the connected console's Host FX back where it was at a moment, from
 * what changed since (netChanges, each value before its first change):
 * newest first, so where one value changed under another (a parameter, then
 * the whole chain) the earliest is what stays. Logged with `writer` in
 * `groupId` (the console's own return's group, so one undo takes back both);
 * null when nothing of this console's Host FX changed since.
 */
export async function restoreHostFxMoment(
  entries: MixDiffEntry[],
  writer: HostFxWriter,
  groupId: string,
): Promise<TrackedResult | null> {
  const consoleId = activeMixer()?.id
  const back = entries
    .filter(
      (e) =>
        e.target.kind === 'hostfx' &&
        e.target.console === consoleId &&
        e.before !== null,
    )
    .reverse()
    .map((e) => ({ target: e.target, param: e.param, value: e.before }))
  if (back.length === 0) return null
  return applyHostFxTracked({
    ...writer,
    groupId,
    changes: back as HostFxValue[],
  })
}
