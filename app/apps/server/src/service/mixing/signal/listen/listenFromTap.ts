import { connectedSession } from '../../console/consoleConnection'
import { syncConsoleMeters } from '../../meters/consoleMeters'
import { clearMeterWatch, setMeterWatch } from '../../meters/meterWatches'
import { collectInputMeters } from '../levels/collectInputMeters'
import { levelsBetween } from '../levels/levelsBetween'
import type { ChannelLevels } from '../levels/types'
import { endPrompt } from '../sessions/endPrompt'
import type { SignalPrompt } from '../sessions/types'
import { untilTime } from '../sessions/untilTime'
import { waitForTap } from '../sessions/waitForTap'

export type TapListen =
  | { levels: ChannelLevels[]; tappedAtMs: number; startedAfterTapMs: number }
  | { cancelled: string }

/**
 * Puts a one-button prompt on the phone page and listens from its tap (after the countdown) for `seconds`, in one
 * call: no turn of the agent between the tap and the window, which once cost most of the claps. The meters are read
 * from before the prompt goes up, so the window is cut from the tap's own time and the floor read before it (the
 * pre-roll) tells "nothing of its own" from "only bleed".
 */
export async function listenFromTap(
  input: {
    sessionId: string
    /** 0-based. */
    step: number
    prompt: Omit<SignalPrompt, 'seconds'>
    seconds: number
    waitSeconds: number
  },
  abort?: AbortSignal,
): Promise<TapListen> {
  connectedSession()
  const watchId = `listen:${input.sessionId}`
  const { readings, stop } = collectInputMeters()
  setMeterWatch(watchId, ['levels'])
  try {
    await syncConsoleMeters()
    const tap = await waitForTap(input, abort)
    if ('cancelled' in tap) return tap
    const endMs = tap.startMs + input.seconds * 1000
    const startedAfterTapMs = Math.max(0, Date.now() - tap.startMs)
    await untilTime(endMs, abort)
    if (abort?.aborted) return { cancelled: 'Cancelled.' }
    endPrompt(input.sessionId, 'listenDone')
    return {
      levels: levelsBetween(readings, tap.startMs, endMs),
      tappedAtMs: tap.tappedAtMs,
      startedAfterTapMs,
    }
  } finally {
    stop()
    clearMeterWatch(watchId)
    await syncConsoleMeters()
  }
}
