import { liveRun, patchRun } from './syncState'
import { clearSyncTimer } from './syncTimer'
import { mixingLogger } from '../../logger'

/**
 * OBS went away under a running test: it ends as failed at once, keeping
 * what to put back for when OBS connects again (recoverSyncTest).
 */
export function abandonSyncTest(reason: string): void {
  const run = liveRun()
  if (!run) return
  clearSyncTimer()
  mixingLogger.warn('OBS sync test failed', { error: reason })
  patchRun({ status: 'failed', error: reason })
}
