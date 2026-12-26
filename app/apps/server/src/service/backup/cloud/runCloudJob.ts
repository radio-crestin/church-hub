import { CloudBackupError } from './CloudBackupError'
import { runBackupJob } from '../progress/runBackupJob'
import type { BackupJob, ReportBackupProgress } from '../progress/types'

/** A cloud backup or restore as the server's one job; another meanwhile is `busy`. */
export function runCloudJob<T>(
  job: {
    kind: BackupJob['kind']
    scheduled?: boolean
    steps: Parameters<typeof runBackupJob>[0]['steps']
  },
  work: (report: ReportBackupProgress) => Promise<T>,
): Promise<T> {
  return runBackupJob({ ...job, target: 'cloud' }, work, () => {
    throw new CloudBackupError('busy', 409)
  })
}
