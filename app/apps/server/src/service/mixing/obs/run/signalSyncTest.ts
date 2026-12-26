import { cancelSyncTest } from './cancelSyncTest'
import { doneSyncTest } from './doneSyncTest'
import { readySyncTest } from './readySyncTest'
import { switchSyncSound } from './switchSyncSound'
import { liveRun } from './syncState'
import { MixingConflictError } from '../../console/mixingErrors'

export type SyncSignal = 'ready' | 'switch' | 'done' | 'cancel'

/** A flash screen's signal for the running test: the app's own, or the phone page's (with its token). */
export async function signalSyncTest(
  event: SyncSignal,
  token?: string,
): Promise<unknown> {
  const run = liveRun()
  if (!run || (token && run.token !== token)) {
    throw new MixingConflictError(
      token
        ? 'This sync test is over: start a new one.'
        : 'No sync test is waiting: start one first (obs_sync_start).',
    )
  }
  if (event === 'ready') return readySyncTest(run.token)
  if (event === 'switch') return switchSyncSound(run.token)
  if (event === 'done') return doneSyncTest(run.token)
  return cancelSyncTest(run.token)
}
