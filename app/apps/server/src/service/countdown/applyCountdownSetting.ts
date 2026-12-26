import { isCountdownOn } from './isCountdownOn'
import { stopCountdown } from './stopCountdown'

/** The countdown was turned on or off: off takes the one shown off too. */
export function applyCountdownSetting(): void {
  if (!isCountdownOn()) stopCountdown()
}
