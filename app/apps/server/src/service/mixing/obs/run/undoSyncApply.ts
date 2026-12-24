import { recordSyncApplied } from './recordSyncApplied'
import { syncState } from './syncState'
import { MixingConflictError } from '../../console/mixingErrors'
import { obsRequester } from '../obsRequester'
import { applySyncSettings } from '../sync/applySyncSettings'
import type {
  AppliedSettings,
  HeldSound,
  SoundOffset,
  SyncApplied,
} from '../types'

/** The sounds of before the last apply, set again: one changed by hand in OBS by then wasn't lined up, and isn't now. */
const goOnWith = (
  { before, soundsBefore = [] }: SyncApplied,
  { audio, other }: AppliedSettings,
): HeldSound[] =>
  soundsBefore.map((sound) => {
    const named = (s?: SoundOffset) => s?.name === sound.name
    const was = [before.audio, before.other].find(named)
    const set = [audio, other].find(named)
    if (!set || was?.offsetMs !== sound.setMs) return sound
    return { ...sound, ...set, setMs: set.offsetMs }
  })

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
    goOnWith(last, applied),
  )
}
