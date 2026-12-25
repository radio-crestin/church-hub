import { applyWaiting } from './applyWaiting'
import { firstObsSound } from './firstObsSound'
import { upsertObsSound } from './store/upsertObsSound'
import { isConsoleConnected } from '../../broadcast/follow/isConsoleConnected'
import { MixingConflictError } from '../../console/mixingErrors'
import { mixingLogger } from '../../logger'
import { text } from '../../planText/planText'
import { ObsNotConnectedError, obsRequester } from '../obsRequester'
import { isSyncTestRunning } from '../run/isSyncTestRunning'

/**
 * What Church Hub does about OBS's sound by itself: a new OBS gets its sound, and a choice that waited is made. The
 * page says why when it can't.
 */
export async function settleObsSound(now?: number): Promise<void> {
  if (isSyncTestRunning()) return
  try {
    await firstObsSound(obsRequester())
    await applyWaiting(now)
  } catch (error) {
    // OBS went away: what waits waits on.
    if (error instanceof ObsNotConnectedError) return
    mixingLogger.warn('OBS sound: it could not be set', {
      error: String(error),
    })
    const why = error instanceof MixingConflictError ? error.text : undefined
    upsertObsSound({
      ...(isConsoleConnected() && { waiting: null }),
      failed: why ?? text('obsSound.notSet'),
    })
  }
}
