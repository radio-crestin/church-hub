import { FALL_DB, loudestAt } from './fellWithGain'
import type { FeedbackCandidate, SpectrumFrame } from './types'

/**
 * Whether a ring that fell with the gain came back once the gain went up again (`again`): FALL_DB over where it fell
 * to (the last two frames of `after`), or within FALL_DB of where it rang (a runaway regrows from the floor, under a
 * voice's formant at first). Feedback returns with the gain; a note that ended while the gain was down (a singer's
 * phrase, a word) doesn't.
 */
export function cameBack(
  ring: FeedbackCandidate,
  after: SpectrumFrame[],
  again: SpectrumFrame[],
): boolean {
  if (again.length === 0) return false
  const back = loudestAt(again, ring.hz)
  return (
    back >= loudestAt(after.slice(-2), ring.hz) + FALL_DB ||
    back >= ring.levelDb - FALL_DB
  )
}
