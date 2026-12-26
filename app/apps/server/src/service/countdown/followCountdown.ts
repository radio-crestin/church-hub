import { rememberCountdown } from './lastCountdown'
import { reachZero } from './reachZero'
import { createLogger } from '../../utils/logger'
import { onPresentationStateBroadcast } from '../../websocket'
import { isFollowingRemoteLive, isLiveConnected } from '../live-sync/liveShown'
import type { PresentationState } from '../presentation/types'

const logger = createLogger('countdown')

let timer: ReturnType<typeof setTimeout> | null = null

function stopTimer() {
  if (timer) clearTimeout(timer)
  timer = null
}

/**
 * How long after its zero a device that follows another's countdown does what
 * was chosen for it: only when the device that presented it did not (it was
 * turned off, its page closed).
 */
const PRESENTER_GONE_MS = 5_000

function waitUntil(moment: number, endsAt: number) {
  timer = setTimeout(
    () => {
      timer = null
      const now = Date.now()
      // A timer may fire a moment early.
      if (now < endsAt) return waitUntil(endsAt, endsAt)
      if (isFollowingRemoteLive()) {
        const since = now - endsAt
        if (since < PRESENTER_GONE_MS)
          return waitUntil(endsAt + PRESENTER_GONE_MS, endsAt)
        // Offline, it can't know what the others show by now.
        if (!isLiveConnected())
          return waitUntil(now + PRESENTER_GONE_MS, endsAt)
      }
      reachZero().catch((error) => {
        logger.error(`What follows the countdown failed: ${error}`)
      })
    },
    Math.max(0, moment - Date.now()),
  )
}

/**
 * Times the countdown the screens show: one replaced, paused or ended stops
 * the timer; one hidden waits for the screens to be shown again.
 */
function follow(state: PresentationState) {
  stopTimer()
  const countdown = state.temporaryContent?.countdown
  if (!countdown) return
  rememberCountdown(countdown)
  if (state.isHidden || countdown.ended || countdown.pausedMs !== null) return
  waitUntil(countdown.endsAt, countdown.endsAt)
}

/** Starts following the screens for a countdown; returns its stop. */
export function followCountdown(): () => void {
  const unsubscribe = onPresentationStateBroadcast(follow)
  return () => {
    unsubscribe()
    stopTimer()
  }
}
