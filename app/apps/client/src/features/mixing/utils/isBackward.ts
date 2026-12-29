import type { MixChange } from '../types'

/** An undo in this log; one that undid an undo is a redo, which counts as a change again. */
export function isBackward(change: MixChange, log: MixChange[]): boolean {
  return (
    change.source === 'undo' &&
    change.undoOf !== null &&
    log.find(({ id }) => id === change.undoOf)?.source !== 'undo'
  )
}
