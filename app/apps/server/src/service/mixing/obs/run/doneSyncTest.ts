import { finishSyncTest } from './finishSyncTest'
import { TAIL_MS } from './readySyncTest'
import { liveRun } from './syncState'
import { scheduleSync } from './syncTimer'
import { MixingConflictError } from '../../console/mixingErrors'

/** The flash screen showed its last flash: the recording stops once the slowest camera caught up. */
export function doneSyncTest(token: string): { ok: true } {
  const run = liveRun()
  if (!run || run.token !== token) {
    throw new MixingConflictError('This sync test is over: start a new one.')
  }
  if (run.status === 'recording') {
    scheduleSync(TAIL_MS, () => void finishSyncTest())
  }
  return { ok: true }
}
