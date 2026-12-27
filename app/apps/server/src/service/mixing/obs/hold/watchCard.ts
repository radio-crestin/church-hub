import type { CardLook } from './cardClock'
import { audioRequest } from '../../audio/audioSidecarClient'
import { broadcastDevice } from '../../broadcast/engine/broadcastDevice'
import { MixingNotConnectedError } from '../../console/mixingErrors'
import { mixingLogger } from '../../logger'

/** A card that couldn't be opened is left alone this long. */
const AGAIN_MS = 5 * 60_000

let watching = false
let notBefore = 0

export async function stopCardWatch(): Promise<void> {
  if (!watching) return
  watching = false
  await audioRequest('card.stop')
}

/**
 * The mixer's card's clock, for an OBS that plays the card by itself: the audio process listens to the card too, beside
 * the mix, and gives it up to whoever needs it. Null when it can't, and for its first seconds.
 */
export async function watchCard(): Promise<CardLook | null> {
  if (Date.now() < notBefore) return null
  try {
    const { run, aheadMs, lateMs } = await audioRequest<{
      run: number
      aheadMs: number | null
      lateMs: number
    }>('card.watch', await broadcastDevice())
    watching = true
    notBefore = 0
    return aheadMs === null ? null : { run: `watch ${run}`, aheadMs, lateMs }
  } catch (error) {
    // No card was tried: it is followed as soon as its mixer is back.
    if (error instanceof MixingNotConnectedError) return null
    // Said once: a mixer that is off stays off for days.
    if (notBefore === 0) {
      mixingLogger.warn('OBS sound: the mixer card’s clock can’t be followed', {
        error: String(error),
      })
    }
    notBefore = Date.now() + AGAIN_MS
    return null
  }
}
