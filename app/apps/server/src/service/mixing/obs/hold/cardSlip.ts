import { aheadSince, cardRate } from './cardClock'
import { inputOpened } from './inputOpened'

/**
 * OBS plays an input that captures a sound card by counting its samples, so the sound slips as the card's clock
 * does, until it is this far off; then OBS puts it back on the computer's clock and counts again (libobs
 * `TS_SMOOTHING_THRESHOLD`).
 */
export const JUMP_MS = 70
/**
 * The first sound OBS got may have come this late, and by as much a fast card's jump comes sooner and a slow card's
 * later; the other way, only a block that comes late moves it. There half way is the least wrong.
 */
const FIRST_LATE_MS = 7
const BLOCK_LATE_MS = 2

/**
 * How late the mixer's sound is (or was `at`) in an OBS input that captures its card, by its clock alone; null: not
 * known.
 */
export function cardSlip(name: string, at = Date.now()): number | null {
  const opened = inputOpened(name)
  const rate = cardRate()
  if (opened === null || rate === null) return null
  const ahead = aheadSince(opened.count) - ((Date.now() - at) * rate) / 1e6
  const slip = ahead % JUMP_MS
  const jumped = Math.abs(ahead) >= JUMP_MS
  const [before, after] =
    ahead > 0 ? [FIRST_LATE_MS, BLOCK_LATE_MS] : [BLOCK_LATE_MS, FIRST_LATE_MS]
  const near =
    Math.abs(slip) > JUMP_MS - before || (jumped && Math.abs(slip) < after)
  return near ? (Math.sign(ahead) * JUMP_MS) / 2 : slip
}
