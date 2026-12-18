import { effectTypesFirst } from './effectTypesFirst'
import { sameMixValue } from './sameMixValue'
import type { UndoOptions, UndoRefusal, UndoResult } from './types'
import { readMixValues } from '../../console/readMixValues'
import type { MixParamValue, MixValue } from '../../types'
import { applyTracked } from '../applyTracked'
import { mixValueKey } from '../mixValueKey'
import type { MixChange } from '../types'

function refusalOf(change: MixChange, force: boolean): UndoRefusal | null {
  if (change.status !== 'applied' || change.before === null) {
    return { changeId: change.id, reason: 'not_undoable' }
  }
  if (change.undoneBy !== null && !force) {
    return { changeId: change.id, reason: 'already_undone' }
  }
  return null
}

const restoring = (change: MixChange) =>
  ({ ...change.change, value: change.before }) as MixValue

/**
 * Writes back what the console had before these changes (oldest first), as
 * one undo group: refused, per change, when the parameter moved since it was
 * made, unless forced.
 */
export async function undoChanges(
  changes: MixChange[],
  options: UndoOptions,
): Promise<UndoResult> {
  const refused: UndoRefusal[] = []
  const undoable = changes.filter((change) => {
    const refusal = refusalOf(change, options.force)
    if (refusal) refused.push(refusal)
    return !refusal
  })
  const current = await readMixValues(undoable.map(restoring))
  // A parameter changed twice in a group is where the last change left it.
  const keyOf = (change: MixChange) =>
    mixValueKey(change.change.target, change.change.param)
  const lastAfter = new Map(undoable.map((c) => [keyOf(c), c.after]))
  const writable = undoable.filter((change, i) => {
    const now = current[i] as MixParamValue
    const expected = lastAfter.get(keyOf(change)) as MixParamValue
    if (options.force || sameMixValue(now, expected)) {
      return true
    }
    refused.push({ changeId: change.id, reason: 'changed_since', current: now })
    return false
  })
  if (writable.length === 0) return { undone: [], refused, failed: null }
  // Newest first, so a parameter changed twice ends where it was before both;
  // an effect's type before the parameters set on it.
  const newestFirst = effectTypesFirst([...writable].reverse())
  const result = await applyTracked(
    {
      changes: newestFirst.map(restoring),
      source: 'undo',
      reason: null,
      userId: options.userId,
      agent: options.agent ?? null,
    },
    newestFirst.map((change) => change.id),
  )
  return { undone: result.applied, refused, failed: result.failed }
}
