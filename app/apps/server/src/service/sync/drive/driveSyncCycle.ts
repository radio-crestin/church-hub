import type { drive_v3 } from 'googleapis'

import { findLibraryFile } from './driveLibraryFile'
import type { DriveSyncResult } from './driveSyncJob'
import { broadcastSyncApplied } from '../../../websocket'
import { refreshPresentedSong } from '../../presented-song/refreshPresentedSong'
import { tellPagesSongsChanged } from '../../presented-song/tellPagesSongsChanged'
import { getPendingKeys } from '../getPendingKeys'
import { noteWaiting, readAgain } from '../readAgain'
import { recordSyncFailure } from '../recordSyncFailure'
import { recordSyncSuccess } from '../recordSyncSuccess'
import { runSyncJob } from '../runSyncJob'
import { getSyncState } from '../syncStateStore'
import type { SyncCycleResult } from '../types'

/**
 * One cycle with the library file on Drive. Nothing changed here since the
 * file's version last merged, by this version of the app: done at once; else
 * a helper merges the two, the first time after an update not during a
 * service (readAgain).
 */
export async function driveSyncCycle(
  drive: drive_v3.Drive,
): Promise<SyncCycleResult> {
  let wroteSongs = false
  try {
    const again = readAgain('drive')
    noteWaiting(again === 'later')
    if (again === 'later') return { success: true, skipped: 'after_service' }
    const state = getSyncState()
    const remoteRef = await findLibraryFile(drive)
    if (
      getPendingKeys().size === 0 &&
      again === 'no' &&
      remoteRef !== null &&
      remoteRef.fileId === state.remoteFileId &&
      remoteRef.version === state.remoteFileVersion
    ) {
      await recordSyncSuccess()
      return { success: true, skipped: 'no_changes' }
    }

    const done = await runSyncJob<DriveSyncResult>('drive-sync', null, {
      onSongs: (songIds) => {
        wroteSongs = true
        refreshPresentedSong(songIds)
      },
    })
    await recordSyncSuccess()
    if (done.reported > 0) {
      refreshPresentedSong()
      broadcastSyncApplied(done.reported)
    }
    return { success: true, applied: done.applied, pushed: done.uploaded }
  } catch (error) {
    if (wroteSongs) tellPagesSongsChanged()
    return { success: false, error: await recordSyncFailure(error) }
  }
}
