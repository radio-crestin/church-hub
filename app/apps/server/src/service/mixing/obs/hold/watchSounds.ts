import { type CardLook, noteCard } from './cardClock'
import { estimateMix } from './estimateMix'
import { holdSounds } from './holdSounds'
import { noteObsStart } from './inputOpened'
import { mixOutput } from './mixOutput'
import { makeSure, noteStall } from './surePlace'
import { stopCardWatch, watchCard } from './watchCard'
import { OBS_FEED } from '../../broadcast/output/obsFeedNames'
import type { OutputStatus } from '../../broadcast/types'
import { mixingLogger } from '../../logger'
import { readAudioState } from '../inventory/readAudioState'
import { obsRequester } from '../obsRequester'
import { isSyncTestRunning } from '../run/isSyncTestRunning'
import { syncState } from '../run/syncState'
import { maybeLive } from '../sound/applyWaiting'
import { newObsConnection } from '../sound/firstObsSound'
import { settleObsSound } from '../sound/settleObsSound'
import { retakeOffset } from '../sync/retakeOffset'

const EVERY_MS = 20_000
/** OBS says it plays a source, or is there, a moment before it does. */
const SETTLES_MS = 2_500

let timer: ReturnType<typeof setInterval> | null = null
let settling: ReturnType<typeof setTimeout> | null = null

/** What the mix's own feed says of the card's clock. */
const mixLook = ({ cardAheadMs }: OutputStatus): CardLook | null =>
  cardAheadMs === null ? null : { run: 'mix', aheadMs: cardAheadMs }

/** A test's: a time past the wait after a service, and how late the card's sound came. */
interface LookAs {
  now?: number
  lateMs?: number
}

/** One look at OBS's sound. Returns what it saw of the card's clock. */
export async function look({
  now,
  lateMs,
}: LookAs = {}): Promise<CardLook | null> {
  await settleObsSound(now)
  try {
    const output = await mixOutput()
    if (output) await stopCardWatch()
    const card = output ? mixLook(output) : await watchCard()
    noteCard(card)
    noteStall(card?.lateMs === undefined ? null : (lateMs ?? card.lateMs))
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
  timer = setInterval(() => void look(), EVERY_MS)
  soundJoined()
}

/**
 * OBS plays the mix where its offset says, then its sound is looked at. A mix nobody lined up yet has no place of its
 * own: OBS is left alone.
 */
async function settle(): Promise<void> {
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
  await look()
}

/** OBS began to read the mix, or reads it again, or connected: its delay may be another one. */
export function soundJoined(): void {
  if (settling) clearTimeout(settling)
  settling = setTimeout(() => void settle(), SETTLES_MS)
}
