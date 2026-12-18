import { endSyncTest } from './endSyncTest'
import { liveRun, syncState } from './syncState'
import type { SyncRun } from '../types'

/**
 * Cancels the running test (only the one with this page token, when given):
 * OBS is put back as it was, its recording stopped and its clip deleted.
 * Returns the test as it ends, or the last one when none runs.
 */
export async function cancelSyncTest(
  token?: string,
  reason = 'Cancelled; OBS is back as it was.',
): Promise<SyncRun | null> {
  const run = liveRun()
  if (!run || (token && run.token !== token)) return syncState().run
  await endSyncTest(run, 'cancelled', reason)
  return syncState().run
}
