import { isBackward } from './isBackward'
import { isUndoable } from './isUndoable'
import { isOnMixer } from '../mixers/utils/isOnMixer'
import type { MixChange } from '../types'

export interface UndoRedoTargets {
  /** The newest change a person, an agent or automation made (or a redo), not undone yet. */
  undo: MixChange | null
  /** The newest undo, while nothing new was made after it. */
  redo: MixChange | null
}

export interface UndoRedoScope {
  /** The connected console. */
  mixerId: string | null
  /** Whether this person has `mixing.setup`. */
  canSetup: boolean
}

/**
 * What the control bar's Undo and Redo act on, from the change log (newest
 * first). An undo that undid an undo is a redo, so it counts as a change
 * again: Undo after Redo takes it back. Only the connected console's
 * changes (`mixerId`): another console's can't be written back now. What
 * needs `mixing.setup` is passed over for who hasn't it (`canSetup`), with
 * all that is undone together with it.
 */
export function undoRedoTargets(
  log: MixChange[],
  { mixerId, canSetup }: UndoRedoScope,
): UndoRedoTargets {
  const refused = new Set(
    log
      .filter((change) => change.needsSetup && !canSetup)
      .map((change) => change.groupId),
  )
  // A setting a new effect reset goes back with its type change, never alone.
  const changes = log.filter(
    (change) =>
      change.resetOf === null &&
      !refused.has(change.groupId) &&
      isOnMixer(change, mixerId),
  )
  const applied = changes.filter((change) => change.status === 'applied')
  const undo =
    applied.find(
      (change) => !isBackward(change, changes) && isUndoable(change),
    ) ?? null
  const newest = applied.find((change) => change.undoneBy === null) ?? null
  const redo =
    newest && isBackward(newest, changes) && isUndoable(newest) ? newest : null
  return { undo, redo }
}
