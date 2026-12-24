import { saveSyncState, syncState } from './syncState'
import type {
  AppliedSettings,
  HeldSound,
  SyncApplied,
  SyncSettings,
} from '../types'

/** The sounds just lined up with the cameras. */
const linedUp = ({ audio, other }: AppliedSettings): HeldSound[] =>
  [audio, other]
    .filter((sound) => sound !== undefined)
    .map((sound) => ({ ...sound, at: Date.now(), setMs: sound.offsetMs }))

/**
 * Keeps what Church Hub just set in OBS, and what it replaced, for undo; its sounds are kept in sync from now on.
 * `sounds`: an undo goes on with those of before.
 */
export function recordSyncApplied(
  what: string,
  before: SyncSettings,
  after: AppliedSettings,
  sounds?: HeldSound[],
): SyncApplied {
  const state = syncState()
  const applied: SyncApplied = {
    at: new Date().toISOString(),
    what,
    before,
    after,
    soundsBefore: state.sounds ?? [],
  }
  state.applied = applied
  state.sounds =
    sounds?.map((sound) => {
      const set = [after.audio, after.other].find((s) => s?.name === sound.name)
      return set ? { ...sound, ...set, setMs: set.offsetMs } : sound
    }) ?? linedUp(after)
  saveSyncState()
  return applied
}
