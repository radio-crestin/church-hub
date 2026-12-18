import type { SyncPattern } from '../types'

/**
 * The flash + beep test signal. The gaps are uneven so a flash pairs with
 * its own beep even when a camera is more than a gap late.
 */
export const SYNC_PATTERN: SyncPattern = {
  beepHz: 1000,
  beepMs: 50,
  flashMs: 100,
  offsetsMs: [0, 1000, 2100, 3000, 4200, 5100, 6000, 7300],
  countdownMs: 3000,
}

/** From the start of the countdown to the end of the last flash. */
export function patternDurationMs(pattern: SyncPattern): number {
  const last = pattern.offsetsMs[pattern.offsetsMs.length - 1] ?? 0
  return pattern.countdownMs + last + pattern.flashMs
}
