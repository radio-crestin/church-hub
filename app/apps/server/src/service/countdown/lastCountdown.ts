import type { ShownCountdown } from './types'

/** Longer ago (or ahead) than this, it was another service's. */
const SAME_SERVICE_MS = 12 * 60 * 60 * 1000

let last: ShownCountdown | null = null

/** Remembers the countdown on the screens, as each change to them is sent. */
export function rememberCountdown(countdown: ShownCountdown | null): void {
  last = countdown
}

/**
 * What an item's countdown was when it was last on the screens in this
 * service: something else shown for a moment does not start it again.
 */
export function lastCountdownOf(itemId: number): ShownCountdown | null {
  return last?.itemId === itemId &&
    Math.abs(last.endsAt - Date.now()) < SAME_SERVICE_MS
    ? last
    : null
}
