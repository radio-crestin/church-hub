import { patchRun } from './syncState'
import { clearSyncTimer } from './syncTimer'
import { tryPutBackObs } from './tryPutBackObs'
import type { SyncRun } from '../types'

/** Ends a test that won't measure (failed, cancelled), then puts OBS back. */
export async function endSyncTest(
  run: SyncRun,
  status: 'failed' | 'cancelled',
  error: string,
): Promise<void> {
  clearSyncTimer()
  patchRun({ status, error })
  await tryPutBackObs(run)
}
