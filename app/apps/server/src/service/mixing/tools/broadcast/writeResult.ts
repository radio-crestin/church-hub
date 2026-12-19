import type { TrackedResult } from '../../changes/types'

/** What a broadcast write tool answers: where it was logged (undo it with osc_undo_change) and what was skipped. */
export function writeResult(result: TrackedResult) {
  return {
    mixer: result.mixer,
    groupId: result.groupId,
    changed: result.applied.length,
    skipped: result.skipped.map((c) => ({
      target: c.change.target,
      param: c.change.param,
      reason: c.skipReason,
    })),
  }
}
