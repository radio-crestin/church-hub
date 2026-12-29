import type { MixChange } from '../types'

/**
 * Whether a change takes one back: an undo of a change, not a redo (the undo
 * of an undo), which counts as a change again. An undo of a redo takes back
 * again, and so on. One whose own change is older than this log is an undo.
 */
export function isBackward(change: MixChange, log: MixChange[]): boolean {
  if (change.source !== 'undo' || change.undoOf === null) return false
  const undone = log.find(({ id }) => id === change.undoOf)
  return !undone || !isBackward(undone, log)
}
