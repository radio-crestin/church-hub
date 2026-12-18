import { putBackObs } from './putBackObs'
import { patchRun } from './syncState'
import { obsConnection } from '../../../livestream/obs/websocket-client'
import { mixingLogger } from '../../logger'
import { obsRequester } from '../obsRequester'
import type { SyncRun } from '../types'

/**
 * Puts OBS back after a test that ended, if OBS is there; when it isn't, the
 * run keeps what to put back and OBS's next connection does it
 * (recoverSyncTest). Never throws.
 */
export async function tryPutBackObs(run: SyncRun): Promise<void> {
  if (!run.restore) return
  if (!obsConnection.isConnected()) {
    mixingLogger.warn('OBS is gone: it is put back when it connects again', {
      run: run.id,
    })
    return
  }
  try {
    await putBackObs(obsRequester(), run)
  } catch (error) {
    mixingLogger.warn('Could not put OBS back after a sync test', {
      error: String(error),
    })
    patchRun({ restoreProblems: [String(error)] })
  }
}
