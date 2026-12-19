import type { UndoOptions, UndoResult } from './types'
import { undoChanges } from './undoChanges'
import { getAppliedGroup } from '../log/getAppliedGroup'

/**
 * undoGroup's own work, for a caller already in the console's turn (a
 * console setup's undo): calling undoGroup there would wait for its own turn.
 */
export async function undoGroupNow(
  groupId: string,
  options: UndoOptions,
): Promise<UndoResult | null> {
  const applied = getAppliedGroup(groupId)
  if (applied.length === 0) return null
  return undoChanges(
    applied.filter((change) => change.undoneBy === null),
    options,
  )
}
