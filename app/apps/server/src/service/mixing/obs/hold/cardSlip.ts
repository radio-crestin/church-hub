import { aheadSince, cardRate } from './cardClock'
import { usuallyLate } from './cardLate'
import { inputOpened } from './inputOpened'

/**
 * OBS plays an input that captures a sound card by counting its samples, so the sound slips as the card's clock
 * does, until it is this far off; then OBS puts it back on the computer's clock and counts again (libobs
 * `TS_SMOOTHING_THRESHOLD`).
 */
export const JUMP_MS = 70
/** What OBS and Church Hub hear of the card may differ by this much. */
const UNSURE_MS = 5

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
  // OBS compares each block of sound with the first it got, and either may have come late: it puts the sound back up to
  // that much sooner, and doesn't say when. Half way is about a video frame off at most.
  const near =
    Math.abs(slip) > JUMP_MS - Math.max(UNSURE_MS, usuallyLate()) ||
    (jumped && Math.abs(slip) < UNSURE_MS)
  return near ? (Math.sign(ahead) * JUMP_MS) / 2 : slip
}
