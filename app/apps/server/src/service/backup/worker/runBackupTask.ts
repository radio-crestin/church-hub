import { stat } from 'node:fs/promises'

import type { PackedCloudCopy } from './packCloudCopy'
import type { BackupTask, TaskMessage, TaskOf } from './types'
import { isCompiledSidecar } from '../../../utils/isCompiledSidecar'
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

/**
 * The worker's file. In the compiled sidecar every worker is an entrypoint
 * of its own (scripts/workerEntrypoints.ts), found by its path from src/;
 * from source, it is the file next to this one.
 */
function workerSpecifier(): string | URL {
  return isCompiledSidecar()
    ? './service/backup/worker/backupWorker.ts'
    : new URL('./backupWorker.ts', import.meta.url)
}

function asError({
  message,
  status,
}: Extract<TaskMessage, { type: 'failed' }>['failure']): Error {
  if (status !== undefined) return new CloudBackupError(message, status)
  if (message === BACKUP_CHECK_FAILED) return new BackupCheckError()
  return new Error(message)
}

/**
 * Runs one heavy part of a backup or a restore on a thread of its own,
 * which ends with it, telling `report` how far it is.
 */
export async function runBackupTask<T extends BackupTask['type']>(
  task: TaskOf<T>,
  report: ReportBackupProgress,
): Promise<TaskResults[T]> {
  const worker = new Worker(workerSpecifier())
  let measuring: ReturnType<typeof setInterval> | undefined
  try {
    return await new Promise<TaskResults[T]>((resolve, reject) => {
      worker.onmessage = ({ data }: MessageEvent<TaskMessage>) => {
        clearInterval(measuring)
        measuring = undefined
        if (data.type === 'progress') report(...data.args)
        else if (data.type === 'growing') {
          const { step, path, bytes: total } = data
          report(step, { done: 0, total })
          const timer = setInterval(async () => {
            const file = await stat(path).catch(() => null)
            // The task may have gone on to its next step meanwhile.
            if (file && timer === measuring) {
              report(step, { done: file.size, total })
            }
          }, MEASURE_EVERY_MS)
          measuring = timer
        } else if (data.type === 'done') resolve(data.result as TaskResults[T])
        else reject(asError(data.failure))
      }
      worker.onerror = (event) => reject(new Error(event.message))
      worker.postMessage(task)
    })
  } finally {
    clearInterval(measuring)
    worker.terminate()
  }
}
