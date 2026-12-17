import type { UndoResult } from './types'
import { undoChanges } from './undoChanges'
import { inConsoleTurn } from '../consoleTurn'
import { getAppliedGroup } from '../log/getAppliedGroup'

/**
 * Undoes a group's applied changes (one override switch, one AI proposal),
 * leaving out those undone already; null when the group applied nothing.
 */
export async function undoGroup(
  groupId: string,
  options: { force: boolean; userId: number | null },
): Promise<UndoResult | null> {
  return inConsoleTurn(async () => {
    const applied = getAppliedGroup(groupId)
    if (applied.length === 0) return null
    return undoChanges(
      applied.filter((change) => change.undoneBy === null),
      options,
    )
  })
}
