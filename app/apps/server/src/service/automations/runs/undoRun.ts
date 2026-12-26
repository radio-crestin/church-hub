import { readRun } from './readRun'
import type { UndoResult } from '../../mixing/changes/undo/types'
import { undoGroup } from '../../mixing/changes/undo/undoGroup'

/**
 * Takes back what a run changed on the mixer, but for what moved since; null
 * when there is nothing to take back. The automation doesn't set it again
 * until its scene or song comes on another time.
 */
export async function undoRun(
  id: number,
  userId: number | null,
): Promise<UndoResult | null> {
  const run = readRun(id)
  if (!run?.changeGroup) return null
  return undoGroup(run.changeGroup, { force: false, userId })
}
