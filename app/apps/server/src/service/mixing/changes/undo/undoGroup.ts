import type { UndoOptions, UndoResult } from './types'
import { undoGroupNow } from './undoGroupNow'
import { inConsoleTurn } from '../consoleTurn'

/**
 * Undoes a group's applied changes (one override switch, one AI proposal),
 * leaving out those undone already; null when the group applied nothing.
 */
export async function undoGroup(
  groupId: string,
  options: UndoOptions,
): Promise<UndoResult | null> {
  return inConsoleTurn(() => undoGroupNow(groupId, options))
}
