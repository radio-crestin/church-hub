import { putBackObs } from './putBackObs'
import { patchRun, staleRun } from './syncState'
import type { ObsRequester } from '../obsRequester'

/** A test cut short by a restart: stop its recording and put OBS back from what it saved. */
export async function recoverSyncTest(obs: ObsRequester): Promise<void> {
  const run = staleRun()
  if (!run) return
  if (run.status === 'recording') {
    await obs.request('StopRecord').catch(() => undefined)
  }
  await putBackObs(obs, run)
  patchRun({
    status: 'cancelled',
    error: 'Church Hub stopped during this test; OBS was put back.',
  })
}
