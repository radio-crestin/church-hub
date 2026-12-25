import { rememberCountdown } from './lastCountdown'
import { reachZero } from './reachZero'
import { createLogger } from '../../utils/logger'
import { onPresentationStateBroadcast } from '../../websocket'
import { isFollowingRemoteLive } from '../live-sync/liveShown'
import type { PresentationState } from '../presentation/types'

const logger = createLogger('countdown')

let timer: ReturnType<typeof setTimeout> | null = null

function stopTimer() {
  if (timer) clearTimeout(timer)
  timer = null
}

function waitFor(endsAt: number) {
  timer = setTimeout(
    () => {
      timer = null
      // A timer may fire a moment early.
      if (Date.now() < endsAt) return waitFor(endsAt)
      reachZero().catch((error) => {
        logger.error(`What follows the countdown failed: ${error}`)
      })
    },
    Math.max(0, endsAt - Date.now()),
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
  if (
    // The device that presented it times it (service/live-sync).
    isFollowingRemoteLive() ||
    state.isHidden ||
    countdown.ended ||
    countdown.pausedMs !== null
  ) {
    return
  }
  waitFor(countdown.endsAt)
}

/** Starts following the screens for a countdown; returns its stop. */
export function followCountdown(): () => void {
  const unsubscribe = onPresentationStateBroadcast(follow)
  return () => {
    unsubscribe()
    stopTimer()
  }
}
