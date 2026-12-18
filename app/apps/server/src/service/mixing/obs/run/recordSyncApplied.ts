import { saveSyncState, syncState } from './syncState'
import type { AppliedSettings, SyncApplied, SyncSettings } from '../types'

/** Keeps what Church Hub just set in OBS, and what it replaced, for undo. */
export function recordSyncApplied(
  what: string,
  before: SyncSettings,
  after: AppliedSettings,
): SyncApplied {
  const applied: SyncApplied = {
    at: new Date().toISOString(),
    what,
    before,
    after,
  }
  syncState().applied = applied
  saveSyncState()
  return applied
}
