import {
  downloadLibrary,
  findLibraryFile,
  uploadLibrary,
} from './driveLibraryFile'
import { getRawDatabase } from '../../../db'
import { saveInBackground } from '../../../db/writeTurns'
import { createLogger } from '../../../utils/logger'
import { getDriveService } from '../../backup/getDriveService'
import { aliveWhile } from '../../heavy-work/aliveWhile'
import type { HeavyJob } from '../../heavy-work/types'
import { adoptRemoteIdentities } from '../adoptRemoteIdentities'
import { applyRemoteChanges } from '../applyRemoteChanges'
import { TOMBSTONE_RETENTION_DAYS } from '../constants'
import { getLatestPendingSeq } from '../getLatestPendingSeq'
import { getPendingKeys } from '../getPendingKeys'
import { libraryChanged } from '../libraryChanged'
import { mergeLibraries } from '../mergeLibraries'
import type { SyncNews } from '../runSyncJob'
import { serializeLibrary } from '../serializeLibrary'
import { getSyncState, updateRemoteFileRef } from '../syncStateStore'
import { rememberKnownNames, unreadNames } from '../unknown-fields/knownNames'
import { takeUpKnownFields } from '../unknown-fields/takeUpKnownFields'

const logger = createLogger('sync')

export interface DriveSyncResult {
  applied: number
  reported: number
  uploaded: boolean
}

/**
 * Merges the library file on Drive with this library, both whole: download →
 * adopt identities → merge (last writer wins) → write what changed here →
 * upload the merged file. Stopped midway and run again, it merges again.
 */
export const driveSyncJob: HeavyJob<null, DriveSyncResult> = (_task, work) =>
  aliveWhile(work, () =>
    syncWithDrive((songIds) =>
      work.tell({ type: 'songs', songIds } satisfies SyncNews),
    ),
  )

async function syncWithDrive(
  onSongs: (songIds: number[]) => void,
): Promise<DriveSyncResult> {
  const drive = await getDriveService()
  if (!drive) throw new Error('not_connected')
  const startedAtSeconds = Math.floor(Date.now() / 1000)
  const state = getSyncState()
  // What the version that last merged the file didn't know: the file's stands.
  const unread = unreadNames('drive')
  if (unread.size > 0) await takeUpKnownFields(unread)
  const remoteRef = await findLibraryFile(drive)
  const remote = remoteRef
    ? await downloadLibrary(drive, remoteRef.fileId)
    : null

  if (remote) await adoptRemoteIdentities(remote)

  // Read after adoption: dirty keys may have been remapped to new uuids.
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
    startedAtSeconds,
    { unread },
  )
  const uploadNeeded = libraryChanged(merged, remote)

  const { reportedCount, appliedCount } = await applyRemoteChanges(applyOps, {
    since: sentUpTo,
    deleted: local.tombstones,
    onSongs,
  })

  let newRef = remoteRef
  if (uploadNeeded) {
    newRef = await uploadLibrary(drive, merged, remoteRef?.fileId ?? null)
    logger.info(
      `Library uploaded to Drive (version ${newRef.version}, ${merged.songs.length} songs, ${merged.schedules.length} schedules)`,
    )
  }

  // Everything this cycle read is now in the shared file. An edit queued
  // after, even in the same second, stays queued for the next cycle.
  await saveInBackground(() => {
    const db = getRawDatabase()
    updateRemoteFileRef(newRef?.fileId ?? null, newRef?.version ?? null)
    if (unread.size > 0) rememberKnownNames('drive')
    db.query('DELETE FROM sync_pending WHERE seq <= ?').run(sentUpTo)
    db.query('DELETE FROM sync_tombstones WHERE deleted_at < ?').run(
      startedAtSeconds - TOMBSTONE_RETENTION_DAYS * 24 * 3600,
    )
  })
  return {
    applied: appliedCount,
    reported: reportedCount,
    uploaded: uploadNeeded,
  }
}
