import { randomUUID } from 'node:crypto'

import { applyHostFxTracked } from './applyHostFxTracked'
import { sameChain } from './chainValue'
import { readHostFxValue } from './readHostFxValue'
import type { HostFxValue } from './types'
import type { MixChange } from '../../changes/types'
import { sameMixValue } from '../../changes/undo/sameMixValue'
import type {
  UndoOptions,
  UndoRefusal,
  UndoResult,
} from '../../changes/undo/types'
import { activeMixer } from '../../mixers/activeMixer'
import type { MixParamValue } from '../../types'

const valueOf = (change: MixChange) => change.change as HostFxValue

function refusalOf(change: MixChange, force: boolean): UndoRefusal | null {
  // A slot belongs to the console it is routed on: written back only while that one is connected.
  if (valueOf(change).target.console !== activeMixer()?.id) {
    return { changeId: change.id, reason: 'other_mixer' }
  }
  if (change.status !== 'applied' || change.before === null) {
    return { changeId: change.id, reason: 'not_undoable' }
  }
  if (change.undoneBy !== null && !force) {
    return { changeId: change.id, reason: 'already_undone' }
  }
  return null
}

function same(
  param: string,
  now: MixParamValue | null,
  expected: MixParamValue,
) {
  if (now === null) return false
  return param === 'chain'
    ? sameChain(String(now), String(expected))
    : sameMixValue(now, expected)
}

/**
 * undoChanges for the virtual mixer's Host FX: writes back what each change
 * replaced (a chain exactly, a parameter or a bypass), newest first, as one
 * undo group. Each is checked when its turn comes, once the newer ones are
 * back (a chain holds its effects' parameters): refused when its value moved
 * since (a plug-in's own state aside), unless forced.
 */
export async function undoHostFxChanges(
  changes: MixChange[],
  options: UndoOptions,
): Promise<UndoResult> {
  const refused: UndoRefusal[] = []
  const undoable = changes.filter((change) => {
    const refusal = refusalOf(change, options.force)
    if (refusal) refused.push(refusal)
    return !refusal
  })
  const groupId = randomUUID()
  const undone: MixChange[] = []
  for (const change of [...undoable].reverse()) {
    const now = await readHostFxValue(valueOf(change))
    const expected = change.after as MixParamValue
    if (!options.force && !same(change.change.param, now, expected)) {
      refused.push({
        changeId: change.id,
        reason: 'changed_since',
        ...(now !== null && { current: now }),
      })
      continue
    }
    const result = await applyHostFxTracked(
      {
        changes: [
          { ...valueOf(change), value: change.before as MixParamValue },
        ],
        groupId,
        source: 'undo',
        reason: null,
        userId: options.userId,
        agent: options.agent ?? null,
      },
      [change.id],
    )
    undone.push(...result.applied)
    if (result.failed) return { undone, refused, failed: result.failed }
  }
  return { undone, refused, failed: null }
}
