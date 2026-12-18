import type { drive_v3 } from 'googleapis'

import { adoptRemoteIdentities } from './adoptRemoteIdentities'
import { applyRemoteChanges } from './applyRemoteChanges'
import { runCloudSyncCycle } from './cloud/runCloudSyncCycle'
import { TOMBSTONE_RETENTION_DAYS } from './constants'
import {
  downloadLibrary,
  findLibraryFile,
  uploadLibrary,
} from './driveLibraryFile'
import { getLatestPendingSeq } from './getLatestPendingSeq'
import { getPendingKeys } from './getPendingKeys'
import { libraryChanged } from './libraryChanged'
import { mergeLibraries } from './mergeLibraries'
import { recordSyncFailure } from './recordSyncFailure'
import { recordSyncSuccess } from './recordSyncSuccess'
import { serializeLibrary } from './serializeLibrary'
import { getSyncConfig, upsertSyncConfig } from './syncConfigStore'
import { getSyncState, updateRemoteFileRef } from './syncStateStore'
import type { SyncCycleResult } from './types'
import { getRawDatabase } from '../../db'
import { createLogger } from '../../utils/logger'
import { broadcastSyncApplied } from '../../websocket'
import { getDriveService } from '../backup/getDriveService'

const logger = createLogger('sync')

let running: Promise<SyncCycleResult> | null = null

/**
 * Runs one sync cycle on the configured transport: the cloud sync service
 * (runCloudSyncCycle) or, as the backup option, the shared Drive library file:
 * download → adopt identities → merge (last-writer-wins) → apply remote
 * changes locally → upload the merged file. A call while a cycle runs waits
 * for it and returns its result; one that `waitsItsTurn` (a sync asked for
 * now) runs its own after it, so what was queued before the call is sent and
 * what the church had is applied when it returns. Failures are recorded on
 * sync_config.lastError for the UI.
 */
export async function runSyncCycle(
  options: { waitsItsTurn?: boolean } = {},
): Promise<SyncCycleResult> {
  if (running && !options.waitsItsTurn) return running
  while (running) await running

  const config = await getSyncConfig()
  if (!config.syncEnabled) return { success: false, skipped: 'disabled' }
  if (config.transport === 'cloud') return runCloudSyncCycle(options)

  const drive = await getDriveService()
  // Another call may have started a cycle while this one read the config.
  if (running) return runSyncCycle(options)
  if (!drive) {
    await upsertSyncConfig({ lastError: 'not_connected' })
    return { success: false, skipped: 'not_connected', error: 'not_connected' }
  }

  running = driveSyncCycle(drive).finally(() => {
    running = null
  })
  return running
}

async function driveSyncCycle(drive: drive_v3.Drive): Promise<SyncCycleResult> {
  const db = getRawDatabase()
  const cycleStartSeconds = Math.floor(Date.now() / 1000)

  try {
    const state = getSyncState()
    const remoteRef = await findLibraryFile(drive)
    const pendingBefore = getPendingKeys()

    // Fast path: nothing changed locally and the remote file version is the
    // one we last merged — no download or upload needed.
    if (
      pendingBefore.size === 0 &&
      remoteRef !== null &&
      remoteRef.fileId === state.remoteFileId &&
      remoteRef.version === state.remoteFileVersion
    ) {
      await recordSyncSuccess()
      return { success: true, skipped: 'no_changes' }
    }

    const remote = remoteRef
      ? await downloadLibrary(drive, remoteRef.fileId)
      : null

    if (remote) adoptRemoteIdentities(remote)

    // Re-read after adoption: dirty keys may have been remapped to new uuids.
    const sentUpTo = getLatestPendingSeq()
    const dirtyKeys = getPendingKeys()
    const local = await serializeLibrary(
      state.deviceId,
      state.deviceName,
      dirtyKeys,
    )

    const { merged, applyOps } = mergeLibraries(
      local,
      remote,
      dirtyKeys,
      cycleStartSeconds,
    )
    const uploadNeeded = libraryChanged(merged, remote)

    const { reportedCount, appliedCount } = await applyRemoteChanges(applyOps)

    let newRef = remoteRef
    if (uploadNeeded) {
      newRef = await uploadLibrary(drive, merged, remoteRef?.fileId ?? null)
      logger.info(
        `Library uploaded to Drive (version ${newRef.version}, ${merged.songs.length} songs, ${merged.schedules.length} schedules)`,
      )
    }
    updateRemoteFileRef(newRef?.fileId ?? null, newRef?.version ?? null)

    // Everything this cycle read is now in the shared file. An edit queued
    // after, even in the same second, stays queued for the next cycle.
    db.query('DELETE FROM sync_pending WHERE seq <= ?').run(sentUpTo)
    db.query('DELETE FROM sync_tombstones WHERE deleted_at < ?').run(
      cycleStartSeconds - TOMBSTONE_RETENTION_DAYS * 24 * 3600,
    )

    await recordSyncSuccess()

    if (reportedCount > 0) broadcastSyncApplied(reportedCount)

    return { success: true, applied: appliedCount, pushed: uploadNeeded }
  } catch (error) {
    return { success: false, error: await recordSyncFailure(error) }
  }
}
