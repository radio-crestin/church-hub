import { saveSyncState, syncState } from './syncState'
import { stalled } from '../hold/surePlace'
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
    .map((sound) => ({
      ...sound,
      at: Date.now(),
      setMs: sound.offsetMs,
      ...(stalled(sound.name) && { unsure: true as const }),
    }))

/**
 * Keeps what Church Hub just set in OBS, and what it replaced, for undo; its sounds are kept in sync from now on.
 * `sounds`: those, where they aren't the ones just lined up.
 */
export function recordSyncApplied(
  what: string,
  before: SyncSettings,
  after: AppliedSettings,
  sounds: HeldSound[] = linedUp(after),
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
  state.sounds = sounds
  saveSyncState()
  return applied
}
