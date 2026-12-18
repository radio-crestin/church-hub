import { putBackObs } from './putBackObs'
import { patchRun } from './syncState'
import { clearSyncTimer } from './syncTimer'
import { mixingLogger } from '../../logger'
import { obsRequester } from '../obsRequester'
import type { SyncRun } from '../types'

/** Ends a test that won't measure (failed, cancelled): OBS is put back first. */
export async function endSyncTest(
  run: SyncRun,
  status: 'failed' | 'cancelled',
  error: string,
): Promise<void> {
  clearSyncTimer()
  try {
    await putBackObs(obsRequester(), run)
  } catch (problem) {
    mixingLogger.warn('Could not put OBS back after a sync test', {
      error: String(problem),
    })
    patchRun({ restoreProblems: [String(problem)] })
  }
  patchRun({ status, error })
}
