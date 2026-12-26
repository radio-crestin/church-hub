import type { SyncPattern } from '../types'

/**
 * The flash + beep test signal. The gaps are uneven so a flash pairs with
 * its own beep even when a camera is more than a gap late, and so the flashes
 * fall all over a video frame, not each at the same point of one: that would
 * put them all off by the same, up to half a frame. As they are, their middle
 * is within 6 ms at any rate from 24 to 60 frames a second.
 */
export const SYNC_PATTERN: SyncPattern = {
  beepHz: 1000,
  beepMs: 50,
  flashMs: 100,
  offsetsMs: [0, 1035, 2127, 3025, 4217, 5105, 6014, 7320],
  countdownMs: 3000,
}

/** From one round's start to the next one's: room for a late sound's last beep before the change, and after it. */
const ROUND_MS = 10_000

/** Two rounds of it, one for each way the mixer's sound reaches OBS; the screen says when to change (`switch`). */
export const TWO_SOUNDS_PATTERN: SyncPattern = {
  ...SYNC_PATTERN,
  offsetsMs: [
    ...SYNC_PATTERN.offsetsMs,
    ...SYNC_PATTERN.offsetsMs.map((ms) => ROUND_MS + ms),
  ],
  switchAtMs: 8700,
}

/** From the start of the countdown to the end of the last flash. */
export function patternDurationMs(pattern: SyncPattern): number {
  const last = pattern.offsetsMs[pattern.offsetsMs.length - 1] ?? 0
  return pattern.countdownMs + last + pattern.flashMs
}
