import { recordSyncApplied } from './recordSyncApplied'
import { syncState } from './syncState'
import { MixingConflictError } from '../../console/mixingErrors'
import { obsRequester } from '../obsRequester'
import { applySyncSettings } from '../sync/applySyncSettings'
import type { SyncApplied } from '../types'

/**
 * Puts back the sync settings the last apply replaced (a test's result, a
 * profile, or an undo: undoing an undo redoes it).
 */
export async function undoSyncApply(): Promise<SyncApplied> {
  const last = syncState().applied
  if (!last) {
    throw new MixingConflictError(
      'Church Hub has not changed OBS’s sync settings: nothing to undo.',
    )
  }
  const applied = await applySyncSettings(obsRequester(), last.before)
  return recordSyncApplied(
    `undo of ${last.what}`,
    last.after,
    applied,
    last.soundsBefore ?? [],
  )
}
