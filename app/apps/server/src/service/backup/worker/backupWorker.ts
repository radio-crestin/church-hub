/**
 * Does one heavy part of a backup or a restore off the server's main
 * thread, so slides, search and music go on while a large database is
 * copied, checked and encrypted. A separate entrypoint of the compiled
 * sidecar (scripts/workerEntrypoints.ts).
 */
import { cleanCopy } from './cleanCopy'
import { packCloudCopy } from './packCloudCopy'
import { snapshotDatabase } from './snapshotDatabase'
import type { BackupTask, TaskMessage, TaskProgress } from './types'
import { unpackCloudCopy } from './unpackCloudCopy'
import { CloudBackupError } from '../cloud/CloudBackupError'

declare const self: Worker

const tell = (message: TaskMessage) => self.postMessage(message)

const progress: TaskProgress = {
  report: (...args) => tell({ type: 'progress', args }),
  growing: (step, path, bytes) => tell({ type: 'growing', step, path, bytes }),
}

function run(task: BackupTask): unknown {
  switch (task.type) {
    case 'snapshot':
      return snapshotDatabase(task, progress)
    case 'clean':
      return cleanCopy(task, progress)
    case 'cloud-pack':
      return packCloudCopy(task, progress)
    case 'cloud-unpack':
      return unpackCloudCopy(task, progress)
  }
}

self.onmessage = async (event: MessageEvent<BackupTask>) => {
  try {
    tell({ type: 'done', result: await run(event.data) })
  } catch (error) {
    tell({
      type: 'failed',
      failure: {
        message: error instanceof Error ? error.message : String(error),
        status: error instanceof CloudBackupError ? error.status : undefined,
      },
    })
  }
}
