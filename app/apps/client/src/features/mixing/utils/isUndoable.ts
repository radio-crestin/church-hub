import type { MixChange } from '../types'

/** A change an undo can write back: applied, its value before known, and not undone yet. */
export function isUndoable(change: MixChange): boolean {
  return (
    change.status === 'applied' &&
    change.before !== null &&
    change.undoneBy === null
  )
}
