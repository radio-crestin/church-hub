import { stat } from 'node:fs/promises'

import type { PackedCloudCopy } from './packCloudCopy'
import type { BackupTask, BackupTold, TaskOf } from './types'
import { HeavyJobError } from '../../heavy-work/errors'
import { runHeavyJob } from '../../heavy-work/runHeavyJob'
import { BACKUP_CHECK_FAILED, BackupCheckError } from '../BackupCheckError'
import { CloudBackupError } from '../cloud/CloudBackupError'
import type { ReportBackupProgress } from '../progress/types'

/** How often a file SQLite is writing is measured. */
const MEASURE_EVERY_MS = 200

interface TaskResults {
  snapshot: undefined
  clean: undefined
  'cloud-pack': PackedCloudCopy
  'cloud-unpack': undefined
}

/** The job's failure as the error it was, for those who tell them apart. */
function asBackupError(error: unknown): unknown {
  if (!(error instanceof HeavyJobError)) return error
  const { message, details } = error.failure
  if (typeof details.status === 'number') {
    return new CloudBackupError(message, details.status)
  }
  return message === BACKUP_CHECK_FAILED ? new BackupCheckError() : error
}

/**
 * Runs one heavy part of a backup or a restore as a heavy job (backupJob),
 * telling `report` how far it is.
 */
export async function runBackupTask<T extends BackupTask['type']>(
  task: TaskOf<T>,
  report: ReportBackupProgress,
): Promise<TaskResults[T]> {
  let measuring: ReturnType<typeof setInterval> | undefined

  const onTell = (told: BackupTold) => {
    clearInterval(measuring)
    measuring = undefined
    if (told.type === 'progress') return report(...told.args)
    const { step, path, bytes: total } = told
    report(step, { done: 0, total })
    const timer = setInterval(async () => {
      const file = await stat(path).catch(() => null)
      // The task may have gone on to its next step meanwhile.
      if (file && timer === measuring) report(step, { done: file.size, total })
    }, MEASURE_EVERY_MS)
    measuring = timer
  }

  try {
    return await runHeavyJob<TaskResults[T]>('backup', task, {
      onTell: (told) => onTell(told as BackupTold),
    })
  } catch (error) {
    throw asBackupError(error)
  } finally {
    clearInterval(measuring)
  }
}
