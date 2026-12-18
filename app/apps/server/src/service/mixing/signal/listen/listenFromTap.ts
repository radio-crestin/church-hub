import { connectedSession } from '../../console/consoleConnection'
import { syncConsoleMeters } from '../../meters/consoleMeters'
import { clearMeterWatch, setMeterWatch } from '../../meters/meterWatches'
import { collectInputMeters } from '../levels/collectInputMeters'
import { levelsBetween } from '../levels/levelsBetween'
import type { ChannelLevels } from '../levels/types'
import { sayOnPage } from '../sessions/sayOnPage'
import { findSignalSession } from '../sessions/signalSessionStore'
import type { SignalPrompt } from '../sessions/types'
import { updateSignalSession } from '../sessions/updateSignalSession'
import { waitForPhone } from '../sessions/waitForPhone'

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
  const { sessionId, step } = input
  const watchId = `listen:${sessionId}`
  const { readings, stop } = collectInputMeters()
  setMeterWatch(watchId, ['levels'])
  try {
    await syncConsoleMeters()
    const sinceMs = Date.now()
    updateSignalSession(sessionId, {
      step,
      prompt: { ...input.prompt, seconds: input.seconds },
      message: null,
    })
    const waited = await waitForPhone(sessionId, step, ['tapped', 'skipped'], {
      sinceMs,
      timeoutMs: input.waitSeconds * 1000,
      signal: abort,
    })
    if (waited.kind !== 'acted' || waited.phone.state === 'skipped') {
      const skipped = waited.kind === 'acted'
      endPrompt(sessionId, skipped ? 'listenSkipped' : 'listenMissed')
      return {
        cancelled: skipped
          ? 'The user tapped Skip.'
          : waited.kind === 'timeout'
            ? `Nobody tapped the button within ${input.waitSeconds} s.`
            : 'Cancelled.',
      }
    }
    const tappedAtMs = waited.phone.atMs
    const startMs = tappedAtMs + (input.prompt.countdownS ?? 0) * 1000
    const endMs = startMs + input.seconds * 1000
    const startedAfterTapMs = Math.max(0, Date.now() - startMs)
    await until(endMs, abort)
    if (abort?.aborted) return { cancelled: 'Cancelled.' }
    endPrompt(sessionId, 'listenDone')
    return {
      levels: levelsBetween(readings, startMs, endMs),
      tappedAtMs,
      startedAfterTapMs,
    }
  } finally {
    stop()
    clearMeterWatch(watchId)
    await syncConsoleMeters()
  }
}

/** Takes the prompt down and says how it went; a page that ended meanwhile is left as it is. */
function endPrompt(
  sessionId: string,
  key: 'listenDone' | 'listenSkipped' | 'listenMissed',
) {
  if (findSignalSession(sessionId)?.status !== 'active') return
  updateSignalSession(sessionId, { prompt: null })
  sayOnPage(sessionId, key, key === 'listenDone' ? 'ok' : 'warn')
}

function until(atMs: number, abort?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(done, Math.max(0, atMs - Date.now()))
    abort?.addEventListener('abort', done, { once: true })
    function done() {
      clearTimeout(timer)
      resolve()
    }
  })
}
