import { applyWaiting } from './applyWaiting'
import { firstObsSound } from './firstObsSound'
import { upsertObsSound } from './store/upsertObsSound'
import { isConsoleConnected } from '../../broadcast/follow/isConsoleConnected'
import { MixingConflictError } from '../../console/mixingErrors'
import { mixingLogger } from '../../logger'
import { text } from '../../planText/planText'
import { ObsNotConnectedError, obsRequester } from '../obsRequester'
import { isSyncTestRunning } from '../run/isSyncTestRunning'

/** A mixer just switched on may have no sound for a moment yet: a choice that waited is tried at this many looks. */
const TRIES = 6
let failures = 0

/**
 * What Church Hub does about OBS's sound by itself: a new OBS gets its sound, and a choice that waited is made. The
 * page says why when it can't.
 */
export async function settleObsSound(now?: number): Promise<void> {
  if (isSyncTestRunning()) return
  try {
    await firstObsSound(obsRequester())
    await applyWaiting(now)
    failures = 0
  } catch (error) {
    // OBS went away: what waits waits on.
    if (error instanceof ObsNotConnectedError) return
    mixingLogger.warn('OBS sound: it could not be set', {
      error: String(error),
    })
    const why = error instanceof MixingConflictError ? error.text : undefined
    if (isConsoleConnected()) failures++
    const givesUp = failures >= TRIES
    if (givesUp) failures = 0
    upsertObsSound({
      ...(givesUp && { waiting: null }),
      failed: why ?? text('obsSound.notSet'),
    })
  }
}
