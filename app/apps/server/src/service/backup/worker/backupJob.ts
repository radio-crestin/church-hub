import { copyFile } from 'node:fs/promises'

import { cleanCopy } from './cleanCopy'
import { packCloudCopy } from './packCloudCopy'
import { removeDatabaseFile } from './removeDatabaseFile'
import { snapshotDatabase } from './snapshotDatabase'
import type { BackupTask, BackupTold, TaskProgress } from './types'
import { unpackCloudCopy } from './unpackCloudCopy'
import type { HeavyJob } from '../../heavy-work/types'

/** The slowest disk a backup is written to, for how long a silent step may take. */
const BYTES_PER_MS = 1000
const SILENT_AT_LEAST_MS = 2 * 60_000

/**
 * One heavy part of a backup or a restore: a large database is copied,
 * checked and encrypted. A part started again starts from its input, which
 * it never changes, and over whatever it had written.
 */
export const backupJob: HeavyJob<BackupTask, unknown> = async (task, work) => {
  const tell = (told: BackupTold) => work.tell(told)
  const progress: TaskProgress = {
    report: (...args) => tell({ type: 'progress', args }),
    growing: (step, path, bytes) => {
      tell({ type: 'growing', step, path, bytes })
      work.expect(SILENT_AT_LEAST_MS + bytes / BYTES_PER_MS)
    },
  }
  switch (task.type) {
    case 'snapshot':
      await removeDatabaseFile(task.path)
      return snapshotDatabase(task, progress)
    case 'clean':
      await removeDatabaseFile(task.path)
      return cleanCopy(task, progress)
    case 'cloud-pack': {
      // It takes the shared songs and Bibles out of the copy it packs.
      const plainPath = `${task.plainPath}-packed`
      try {
        await removeDatabaseFile(plainPath)
        await copyFile(task.plainPath, plainPath)
        return await packCloudCopy({ ...task, plainPath }, progress)
      } finally {
        await removeDatabaseFile(plainPath)
      }
    }
    case 'cloud-unpack':
      await removeDatabaseFile(task.plainPath)
      return unpackCloudCopy(task, progress)
  }
}
