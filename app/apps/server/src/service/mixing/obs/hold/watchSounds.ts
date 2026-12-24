import { noteCard } from './cardClock'
import { noteObsStart } from './cardSlip'
import { estimateMix } from './estimateMix'
import { holdSounds } from './holdSounds'
import { mixOutput } from './mixOutput'
import { mixingLogger } from '../../logger'
import { obsRequester } from '../obsRequester'
import { isSyncTestRunning } from '../run/isSyncTestRunning'

const EVERY_MS = 20_000
/** OBS says it plays a source a moment before it does. */
const SETTLES_MS = 2_500

let timer: ReturnType<typeof setInterval> | null = null
let settling: ReturnType<typeof setTimeout> | null = null

async function look(): Promise<void> {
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

/** While OBS is connected, its sound is kept in sync with the cameras. */
export function watchSounds(connected: boolean): void {
  if (timer) clearInterval(timer)
  timer = null
  if (!connected) return
  noteObsStart(obsRequester()).catch((error: unknown) =>
    mixingLogger.debug('OBS sound: OBS did not say how long it runs', {
      error: String(error),
    }),
  )
  timer = setInterval(() => void look(), EVERY_MS)
}

/** OBS began to read the mix, or reads it again: its delay may be another one. */
export function soundJoined(): void {
  if (settling) clearTimeout(settling)
  settling = setTimeout(() => void look(), SETTLES_MS)
}
