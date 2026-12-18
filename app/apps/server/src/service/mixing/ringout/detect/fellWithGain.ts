import { levelAt } from './spectrumMath'
import type { FeedbackCandidate, SpectrumFrame } from './types'

/** Once the gain comes down, the loop's ring falls at least this far; a voice or an instrument doesn't follow the gain. */
export const FALL_DB = 6

/** The loudest a set of frames is at a frequency, dB. */
export const loudestAt = (frames: SpectrumFrame[], hz: number) =>
  Math.max(...frames.map((f) => levelAt(f.hz, f.db, hz)))

/**
 * Whether a ring fell with the gain: in the last two frames after the back-off (`after`) it is FALL_DB under where it
 * rang. Feedback lives on the loop's gain, so it falls or dies at once; a held note someone sings or plays near the mic
 * stays where it was, and is not notched.
 */
export function fellWithGain(
  ring: FeedbackCandidate,
  after: SpectrumFrame[],
): boolean {
  const last = after.slice(-2)
  return last.length > 0 && loudestAt(last, ring.hz) <= ring.levelDb - FALL_DB
}
