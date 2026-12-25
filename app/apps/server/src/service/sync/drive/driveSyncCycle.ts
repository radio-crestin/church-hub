import type { drive_v3 } from 'googleapis'

import { findLibraryFile } from './driveLibraryFile'
import type { DriveSyncResult } from './driveSyncJob'
import { broadcastSyncApplied } from '../../../websocket'
import { getPendingKeys } from '../getPendingKeys'
import { recordSyncFailure } from '../recordSyncFailure'
import { recordSyncSuccess } from '../recordSyncSuccess'
import { runSyncJob } from '../runSyncJob'
import { getSyncState } from '../syncStateStore'
import type { SyncCycleResult } from '../types'

/**
 * One cycle with the library file on Drive. Nothing changed here since the
 * file's version last merged: done at once; else a helper merges the two.
 */
export async function driveSyncCycle(
  drive: drive_v3.Drive,
): Promise<SyncCycleResult> {
  try {
    const state = getSyncState()
    const remoteRef = await findLibraryFile(drive)
    if (
      getPendingKeys().size === 0 &&
      remoteRef !== null &&
      remoteRef.fileId === state.remoteFileId &&
      remoteRef.version === state.remoteFileVersion
    ) {
      await recordSyncSuccess()
      return { success: true, skipped: 'no_changes' }
    }

    const done = await runSyncJob<DriveSyncResult>('drive-sync', null)
    await recordSyncSuccess()
    if (done.reported > 0) broadcastSyncApplied(done.reported)
    return { success: true, applied: done.applied, pushed: done.uploaded }
  } catch (error) {
    return { success: false, error: await recordSyncFailure(error) }
  }
}
