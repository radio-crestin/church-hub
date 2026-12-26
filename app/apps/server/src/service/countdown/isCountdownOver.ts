import type { ShownCountdown } from './types'

/** Whether a countdown has nothing left to count: ended, or its moment passed. */
export function isCountdownOver(countdown: ShownCountdown): boolean {
  return (
    countdown.ended !== null ||
    (countdown.pausedMs === null && countdown.endsAt <= Date.now())
  )
}
