import { serverNow } from '~/features/presentation/socket/serverClock'
import type { ShownCountdown } from '../types'

/** The time left now, by the church computer's clock (ms); 0 once it ended. */
export function msLeft(countdown: ShownCountdown): number {
  if (countdown.ended) return 0
  return Math.max(0, countdown.pausedMs ?? countdown.endsAt - serverNow())
}

/** The same in whole seconds, as the screens show it: 0 only at its zero. */
export const secondsLeft = (countdown: ShownCountdown): number =>
  Math.ceil(msLeft(countdown) / 1000)
