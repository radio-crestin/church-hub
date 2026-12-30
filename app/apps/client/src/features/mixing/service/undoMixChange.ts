import { mixingRequest } from './mixingRequest'
import type { UndoResult } from '../types'

/** What the person said yes to. */
export interface UndoAgreed {
  /** Undo even where the value moved since. */
  force?: boolean
  /** Undo though it removes a mixer. */
  confirmRemoval?: boolean
}

/** Writes back what one change replaced, or every change of a group. */
export function undoMixChange(
  target: { changeId: number } | { groupId: string },
  { force = false, confirmRemoval = false }: UndoAgreed = {},
): Promise<UndoResult> {
  const path =
    'changeId' in target
      ? `changes/${target.changeId}/undo`
      : `changes/groups/${encodeURIComponent(target.groupId)}/undo`
  return mixingRequest<UndoResult>(path, { force, confirmRemoval })
}
