import type { ShownCountdown } from '../types'

/** Whether the screens draw it: until its zero, or past it when it keeps 00:00. */
export function isCountdownShown(
  countdown: ShownCountdown | null | undefined,
): countdown is ShownCountdown {
  if (!countdown) return false
  return (
    countdown.ended === null ||
    (countdown.ended === 'zero' && countdown.config.atZero === 'stay')
  )
}
