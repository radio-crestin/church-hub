import { aheadSince, cardRate } from './cardClock'
import { inputOpened } from './inputOpened'

/**
 * OBS plays an input that captures a sound card by counting its samples, so the sound slips as the card's clock
 * does, until it is this far off; then OBS puts it back on the computer's clock and counts again (libobs
 * `TS_SMOOTHING_THRESHOLD`).
 */
const JUMP_MS = 70
/** Where the jump may be a moment away, or just behind: half way is the least wrong. */
const BEFORE_MS = 3
const AFTER_MS = 3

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
  const near =
    Math.abs(slip) > JUMP_MS - BEFORE_MS ||
    (jumped && Math.abs(slip) < AFTER_MS)
  return near ? (Math.sign(ahead) * JUMP_MS) / 2 : slip
}
