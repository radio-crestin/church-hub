import { applyMixerTracked } from './applyMixerTracked'
import { readMixerValue } from './readMixerValue'
import { shortMixerChange } from './shortMixerChange'
import type { MixerValue, MixerWriter } from './types'
import type { MixChange } from '../../changes/types'
import type {
  UndoOptions,
  UndoRefusal,
  UndoResult,
} from '../../changes/undo/types'
import { switchOffMixer } from '../virtual/switchOffMixer'

const valueOf = (change: MixChange) => change.change as MixerValue

function refusalOf(
  change: MixChange,
  { force, confirmRemoval }: UndoOptions,
): UndoRefusal | null {
  const changeId = change.id
  if (change.status !== 'applied' || change.before === null) {
    return { changeId, reason: 'not_undoable' }
  }
  if (change.undoneBy !== null && !force) {
    return { changeId, reason: 'already_undone' }
  }
  const now = readMixerValue(valueOf(change))
  if (now === null) return { changeId, reason: 'mixer_removed' }
  // One added and set up since goes with all of that: only when it is asked for again (`force`), or was agreed to.
  const agreed = force || (confirmRemoval && change.before === '')
  return now !== change.after && !agreed
    ? { changeId, reason: 'changed_since' }
    : null
}

/**
 * undoChanges for the mixers themselves: one added goes (switched off first), one removed comes back whole under its
 * id, a name or setting is what it was. Newest first, in undo group `groupId`.
 */
export async function undoMixerChanges(
  changes: MixChange[],
  options: UndoOptions,
  groupId: string,
): Promise<UndoResult> {
  const refused: UndoRefusal[] = []
  const undone: MixChange[] = []
  const writer: MixerWriter = {
    source: 'undo',
    reason: null,
    userId: options.userId,
    agent: options.agent ?? null,
  }
  for (const change of [...changes].reverse()) {
    const refusal = refusalOf(change, options)
    if (refusal) {
      refused.push(refusal)
      continue
    }
    const { target, param } = valueOf(change)
    const value = change.before as string
    if (target.mixer === 'virtual' && param === 'saved' && value === '') {
      await switchOffMixer(target.id, writer, groupId)
    }
    const { applied } = await applyMixerTracked({
      ...writer,
      groupId,
      changes: [{ target, param, value, undoOf: change.id }],
    })
    undone.push(...applied.map(shortMixerChange))
  }
  return { undone, refused, failed: null }
}
