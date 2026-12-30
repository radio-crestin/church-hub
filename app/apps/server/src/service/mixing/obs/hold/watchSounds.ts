import type { CardLook } from './cardClock'
import { estimateMix } from './estimateMix'
import { holdSounds } from './holdSounds'
import { noteObsStart } from './inputOpened'
import { mixOutput } from './mixOutput'
import { openLeftClosed } from './reopenInput'
import { seeCard } from './seeCard'
import { makeSure } from './surePlace'
import { stopCardWatch } from './watchCard'
import { OBS_FEED } from '../../broadcast/output/obsFeedNames'
import { mixingLogger } from '../../logger'
import { readAudioState } from '../inventory/readAudioState'
import { obsRequester } from '../obsRequester'
import { anothersSound } from '../owner/anothersSound'
import { isSyncTestRunning } from '../run/isSyncTestRunning'
import { syncState } from '../run/syncState'
import { maybeLive } from '../sound/applyWaiting'
import { newObsConnection } from '../sound/firstObsSound'
import { settleObsSound } from '../sound/settleObsSound'
import { retakeOffset } from '../sync/retakeOffset'
import { turns } from '../turns'

const EVERY_MS = 20_000
/** OBS says it plays a source, or is there, a moment before it does. */
const SETTLES_MS = 2_500

let timer: ReturnType<typeof setInterval> | null = null
let settling: ReturnType<typeof setTimeout> | null = null
/** One look at a time: two at once would each line up the same sound, and take the other's offset for the user's. */
const inTurn = turns()

/** Another Church Hub's sound is in OBS, which this one leaves as it is; or OBS doesn't say. */
async function isAnothers(): Promise<boolean> {
  try {
    return await anothersSound(obsRequester())
  } catch (error) {
    mixingLogger.debug('OBS sound: not known whose it is', {
      error: String(error),
    })
    return true
  }
}

async function lookNow(now?: number): Promise<CardLook | null> {
  if (await isAnothers()) return null
  await settleObsSound(now)
  try {
    const output = await mixOutput()
    const card = await seeCard({ output })
    await makeSure(obsRequester(), now)
    if (output?.feed.state === 'connected' && !isSyncTestRunning()) {
      await estimateMix(obsRequester())
    }
    await holdSounds()
    return card
  } catch (error) {
    mixingLogger.debug('OBS sound: not checked', { error: String(error) })
    return null
  }
}

/** One look at OBS's sound. Returns what it saw of the card's clock. `now`: a test's, past the wait after a service. */
export const look = (now?: number): Promise<CardLook | null> =>
  inTurn(() => lookNow(now))

/** While OBS is connected, it has the sound it is to have, in sync with the cameras. */
export function watchSounds(connected: boolean): void {
  if (timer) clearInterval(timer)
  timer = null
  if (!connected) {
    stopCardWatch().catch((error: unknown) =>
      mixingLogger.debug('OBS sound: the card is still watched', {
        error: String(error),
      }),
    )
    return
  }
  maybeLive()
  newObsConnection()
  noteObsStart(obsRequester()).catch((error: unknown) =>
    mixingLogger.debug('OBS sound: OBS did not say how long it runs', {
      error: String(error),
    }),
  )
  openLeftClosed(obsRequester()).catch((error: unknown) =>
    mixingLogger.warn('OBS sound: an input may be without its sound card', {
      error: String(error),
    }),
  )
  timer = setInterval(() => void look(), EVERY_MS)
  soundJoined()
}

/**
 * OBS plays the mix where its offset says, then its sound is looked at. A mix nobody lined up yet has no place of its
 * own: OBS is left alone.
 */
async function settle(): Promise<void> {
  if (await isAnothers()) return
  try {
    const obs = obsRequester()
    const mix = await readAudioState(obs, OBS_FEED)
    const held = syncState().sounds?.some(({ name }) => name === OBS_FEED)
    if (mix && (held || mix.syncOffsetMs !== 0)) {
      await retakeOffset(obs, OBS_FEED)
    }
  } catch (error) {
    mixingLogger.debug('OBS sound: the mix was not put in its place', {
      error: String(error),
    })
  }
  await lookNow()
}

/** OBS began to read the mix, or reads it again, or connected: its delay may be another one. */
export function soundJoined(): void {
  if (settling) clearTimeout(settling)
  settling = setTimeout(() => void inTurn(settle), SETTLES_MS)
}
