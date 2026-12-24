import { cardAhead, cardRate } from './cardClock'
import type { ObsRequester } from '../obsRequester'

/**
 * OBS plays an input that captures a sound card by counting its samples, so the sound slips as the card's clock
 * does, until it is this far off; then OBS puts it back on the computer's clock and counts again (libobs
 * `TS_SMOOTHING_THRESHOLD`).
 */
const JUMP_MS = 70
/** Where the jump may be a moment away, or just behind: half way is the least wrong. */
const BEFORE_MS = 3
const AFTER_MS = 3

/** When OBS opened its inputs, and what `cardAhead` was then. */
let opened: { at: number; aheadMs: number } | null = null
/** Two readings of one start of OBS are this close. */
const SAME_START_MS = 5_000

/** OBS is there: its inputs opened when it started, so many frames ago. */
export async function noteObsStart(obs: ObsRequester): Promise<void> {
  const [stats, video] = await Promise.all([
    obs.request<{ renderTotalFrames?: number }>('GetStats'),
    obs.request<{ fpsNumerator: number; fpsDenominator: number }>(
      'GetVideoSettings',
    ),
  ])
  const upMs =
    ((stats.renderTotalFrames ?? 0) * 1000 * video.fpsDenominator) /
    video.fpsNumerator
  const at = Date.now() - upMs
  // Only the connection was gone: the count goes on.
  if (opened && Math.abs(opened.at - at) < SAME_START_MS) return
  opened = { at, aheadMs: cardAhead() - (upMs * (cardRate() ?? 0)) / 1e6 }
}

/** How late the mixer's sound is now in an OBS input that captures its card, by its clock alone; null: not known. */
export function cardSlip(): number | null {
  if (opened === null || cardRate() === null) return null
  const ahead = cardAhead() - opened.aheadMs
  const slip = ahead % JUMP_MS
  const jumped = Math.abs(ahead) >= JUMP_MS
  const near =
    Math.abs(slip) > JUMP_MS - BEFORE_MS ||
    (jumped && Math.abs(slip) < AFTER_MS)
  return near ? (Math.sign(ahead) * JUMP_MS) / 2 : slip
}
