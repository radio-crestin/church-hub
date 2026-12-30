import { putBackObs } from './putBackObs'
import { liveRun, patchRun, staleRun, syncState } from './syncState'
import type { ObsRequester } from '../obsRequester'
import { anothersSound } from '../owner/anothersSound'

/**
 * OBS is there again: a test cut short by a restart, or one that ended while
 * OBS was gone, puts OBS back from what it saved (its recording too).
 */
export async function recoverSyncTest(obs: ObsRequester): Promise<void> {
  const { run } = syncState()
  if (!run || liveRun() === run || (await anothersSound(obs))) return
  if (staleRun() === run) {
    patchRun({
      status: 'cancelled',
      error: 'Church Hub stopped during this test; OBS was put back.',
    })
  }
  await putBackObs(obs, run)
}
