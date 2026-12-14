import { mixingRequest } from './mixingRequest'
import type { UndoResult } from '../types'

/** Writes back what one change replaced, or every change of a group; `force` even where the value moved since. */
export function undoMixChange(
  target: { changeId: number } | { groupId: string },
  force = false,
): Promise<UndoResult> {
  const path =
    'changeId' in target
      ? `changes/${target.changeId}/undo`
      : `changes/groups/${encodeURIComponent(target.groupId)}/undo`
  return mixingRequest<UndoResult>(path, { force })
}
