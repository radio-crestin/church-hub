import type { TFunction } from 'i18next'

import { writtenBackText } from './writtenBackText'
import type { HistoryWay, TakenBack } from '../own-writes/takenBackBy'
import type { MixState } from '../types'

const REASON_KEYS = {
  late: 'changes.lastStillGoing',
  refused: 'changes.lastFailed',
  unanswered: 'changes.lastUnanswered',
  notUndoable: 'changes.notUndoable',
} as const

/** Why Undo or Redo took nothing back, and what it takes back now. */
export function nothingUndoneText(
  way: HistoryWay,
  taken: Exclude<TakenBack, { groupId: string }>,
  mix: MixState | undefined,
  t: TFunction<'mixing'>,
): string {
  if (taken.nothing !== 'overtaken') return t(REASON_KEYS[taken.nothing])
  if (!taken.next) {
    return t(way === 'undo' ? 'bar.nothingToUndo' : 'changes.nothingToRedoNow')
  }
  const what = writtenBackText(taken.next, mix, t)
  return t(way === 'undo' ? 'changes.undoOvertaken' : 'changes.redoOvertaken', {
    what,
  })
}
