import { noteCard } from './cardClock'
import { noteObsStart } from './cardSlip'
import { estimateMix } from './estimateMix'
import { holdSounds } from './holdSounds'
import { mixOutput } from './mixOutput'
import { OBS_FEED } from '../../broadcast/output/obsFeedNames'
import { mixingLogger } from '../../logger'
import { obsRequester } from '../obsRequester'
import { isSyncTestRunning } from '../run/isSyncTestRunning'
import { maybeLive } from '../sound/applyWaiting'
import { newObsConnection } from '../sound/firstObsSound'
import { settleObsSound } from '../sound/settleObsSound'
import { retakeOffset } from '../sync/retakeOffset'

const EVERY_MS = 20_000
/** OBS says it plays a source, or is there, a moment before it does. */
const SETTLES_MS = 2_500

let timer: ReturnType<typeof setInterval> | null = null
let settling: ReturnType<typeof setTimeout> | null = null

/** One look at OBS's sound; `now`: a test's, past the wait after a service. */
export async function look(now?: number): Promise<void> {
  await settleObsSound(now)
  try {
    const output = await mixOutput()
    noteCard(output?.cardAheadMs ?? null)
    if (output?.feed.state === 'connected' && !isSyncTestRunning()) {
      await estimateMix(obsRequester())
    }
    await holdSounds()
  } catch (error) {
    mixingLogger.debug('OBS sound: not checked', { error: String(error) })
  }
}

/** While OBS is connected, it has the sound it is to have, in sync with the cameras. */
export function watchSounds(connected: boolean): void {
  if (timer) clearInterval(timer)
  timer = null
  if (!connected) return
  maybeLive()
  newObsConnection()
  noteObsStart(obsRequester()).catch((error: unknown) =>
    mixingLogger.debug('OBS sound: OBS did not say how long it runs', {
      error: String(error),
    }),
  )
  timer = setInterval(() => void look(), EVERY_MS)
  soundJoined()
}

/** OBS plays the mix where its offset says, then its sound is looked at. */
async function settle(): Promise<void> {
  try {
    await retakeOffset(obsRequester(), OBS_FEED)
  } catch (error) {
    mixingLogger.debug('OBS sound: the mix has no offset to take again', {
      error: String(error),
    })
  }
  await look()
}

/** OBS began to read the mix, or reads it again, or connected: its delay may be another one. */
export function soundJoined(): void {
  if (settling) clearTimeout(settling)
  settling = setTimeout(() => void settle(), SETTLES_MS)
}
