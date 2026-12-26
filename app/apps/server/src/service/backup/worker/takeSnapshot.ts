import { inDatabaseTurn } from './inDatabaseTurn'
import { runBackupTask } from './runBackupTask'
import { getDatabasePath } from '../../../utils/paths'
import type { ReportBackupProgress } from '../progress/types'

/** A consistent copy of the live database at `path`, a new temp file (snapshotDatabase). */
export function takeSnapshot(
  path: string,
  report: ReportBackupProgress,
): Promise<undefined> {
  return inDatabaseTurn(() =>
    runBackupTask(
      { type: 'snapshot', databasePath: getDatabasePath(), path },
      report,
    ),
  )
}
