import { endSyncTest } from './endSyncTest'
import { liveRun, syncState } from './syncState'
import { clearSyncTimer } from './syncTimer'
import { obsRequester } from '../obsRequester'
import type { SyncRun } from '../types'

/**
 * Cancels the running test (only the one with this token, when given): its
 * recording is stopped and thrown away, and OBS is put back as it was.
 * Returns the test as it ends, or the last one when none runs.
 */
export async function cancelSyncTest(
  token?: string,
  reason = 'Cancelled; OBS is back as it was.',
): Promise<SyncRun | null> {
  const run = liveRun()
  if (!run || (token && run.id !== token)) return syncState().run
  clearSyncTimer()
  if (run.status === 'recording') {
    await obsRequester()
      .request('StopRecord')
      .catch(() => undefined)
  }
  await endSyncTest(run, 'cancelled', reason)
  return syncState().run
}
