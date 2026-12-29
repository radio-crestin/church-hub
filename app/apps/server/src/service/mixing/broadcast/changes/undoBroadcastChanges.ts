import { applyBroadcastNow } from './applyBroadcastTracked'
import { inBroadcastTurn } from './inBroadcastTurn'
import { mixStateOf, readMixStates } from './mixStates'
import { readBroadcastValue } from './readBroadcastValue'
import { targetMixerId } from './targetMixerId'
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
import { readVirtualMixers } from '../../mixers/virtual/store/readVirtualMixers'
import type { MixParamValue } from '../../types'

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
 * undoChanges for the virtual mixers: writes back what each change replaced, newest first, as one undo group and one
 * new setup for each mixer. Each is checked as its turn comes, once the newer ones are back: refused when its
 * value moved since, or its node or insert is gone, unless forced (then a gone one is still refused).
 */
export function undoBroadcastChanges(
  changes: MixChange[],
  options: UndoOptions,
  groupId: string,
): Promise<UndoResult> {
  return inBroadcastTurn(async () => {
    const refused: UndoRefusal[] = []
    const { mixers } = readVirtualMixers()
    const kept = changes.filter((change) => {
      const there = mixers.some((m) => m.id === targetMixerId(valueOf(change)))
      // Bring the mixer back first: its removal is in Changes too.
      if (!there) refused.push({ changeId: change.id, reason: 'mixer_removed' })
      return there
    })
    const drafts = structuredClone(readMixStates(kept.map(valueOf)))
    const back: BroadcastValue[] = []
    const undoOf: number[] = []
    for (const change of [...kept].reverse()) {
      const refusal = refusalOf(change, options.force)
      if (refusal) {
        refused.push(refusal)
        continue
      }
      const draft = mixStateOf(drafts, valueOf(change))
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
        groupId,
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
