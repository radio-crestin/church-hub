import { applyBroadcastNow } from './applyBroadcastTracked'
import { inBroadcastTurn } from './inBroadcastTurn'
import { readBroadcastValue } from './readBroadcastValue'
import type { BroadcastValue } from './types'
import { writeBroadcastValue } from './writeBroadcastValue'
import type { MixChange } from '../../changes/types'
import { sameMixValue } from '../../changes/undo/sameMixValue'
import type {
  UndoOptions,
  UndoRefusal,
  UndoResult,
} from '../../changes/undo/types'
import { MixingInputError } from '../../console/mixingErrors'
import type { MixParamValue } from '../../types'
import { readBroadcastState } from '../store/readBroadcastState'

const valueOf = (change: MixChange) => change.change as BroadcastValue

function refusalOf(change: MixChange, force: boolean): UndoRefusal | null {
  if (change.status !== 'applied' || change.before === null) {
    return { changeId: change.id, reason: 'not_undoable' }
  }
  if (change.undoneBy !== null && !force) {
    return { changeId: change.id, reason: 'already_undone' }
  }
  return null
}

/**
 * undoChanges for the virtual mixer's broadcast mix: writes back what each change replaced, newest first, as one
 * undo group and one new setup. Each is checked as its turn comes, once the newer ones are back: refused when its
 * value moved since, or its node or insert is gone, unless forced (then a gone one is still refused).
 */
export function undoBroadcastChanges(
  changes: MixChange[],
  options: UndoOptions,
): Promise<UndoResult> {
  return inBroadcastTurn(async () => {
    const refused: UndoRefusal[] = []
    const draft = structuredClone(readBroadcastState())
    const back: BroadcastValue[] = []
    const undoOf: number[] = []
    for (const change of [...changes].reverse()) {
      const refusal = refusalOf(change, options.force)
      if (refusal) {
        refused.push(refusal)
        continue
      }
      const now = readBroadcastValue(draft, valueOf(change))
      const expected = change.after as MixParamValue
      if (!options.force && (now === null || !sameMixValue(now, expected))) {
        refused.push({
          changeId: change.id,
          reason: 'changed_since',
          ...(now !== null && { current: now }),
        })
        continue
      }
      const value = {
        ...valueOf(change),
        value: change.before as MixParamValue,
      }
      try {
        writeBroadcastValue(draft, value)
      } catch (error) {
        if (!(error instanceof MixingInputError)) throw error
        refused.push({ changeId: change.id, reason: 'changed_since' })
        continue
      }
      back.push(value)
      undoOf.push(change.id)
    }
    if (back.length === 0) return { undone: [], refused, failed: null }
    const result = await applyBroadcastNow(
      {
        changes: back,
        source: 'undo',
        reason: null,
        userId: options.userId,
        agent: options.agent ?? null,
      },
      undoOf,
    )
    return { undone: result.applied, refused, failed: null }
  })
}
