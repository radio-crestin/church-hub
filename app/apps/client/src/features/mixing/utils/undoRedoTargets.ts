import { isUndoable } from './isUndoable'
import type { MixChange } from '../types'

export interface UndoRedoTargets {
  /** The newest change a person, an agent or automation made (or a redo), not undone yet. */
  undo: MixChange | null
  /** The newest undo, while nothing new was made after it. */
  redo: MixChange | null
}

/**
 * What the control bar's Undo and Redo act on, from the change log (newest
 * first). An undo that undid an undo is a redo, so it counts as a change
 * again: Undo after Redo takes it back.
 */
export function undoRedoTargets(changes: MixChange[]): UndoRedoTargets {
  const byId = new Map(changes.map((change) => [change.id, change]))
  const isBackward = (change: MixChange) =>
    change.source === 'undo' &&
    change.undoOf !== null &&
    byId.get(change.undoOf)?.source !== 'undo'
  const applied = changes.filter((change) => change.status === 'applied')
  const undo =
    applied.find((change) => !isBackward(change) && isUndoable(change)) ?? null
  const newest = applied.find((change) => change.undoneBy === null) ?? null
  const redo =
    newest && isBackward(newest) && isUndoable(newest) ? newest : null
  return { undo, redo }
}
