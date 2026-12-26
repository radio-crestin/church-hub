import { READ_AHEAD_SECONDS } from './planParts'
import type { VerseTiming } from './types'

/** No verse begins on the chord a tune ends with. */
export const LAST_CHORD_SECONDS = 1
/** Closer to the one before it, it is that same music again, set by ear. */
const SHORTEST_SLIDE_SECONDS = 2

/** The second of the file a slide that goes up at `time` is sung to. */
function fileSecondAt({ parts }: VerseTiming, time: number): number {
  const sungBy = time + READ_AHEAD_SECONDS + 0.05
  const part = parts.findLast(({ at }) => at <= sungBy) ?? parts[0]
  return part ? part.from + time - part.at : time
}

/**
 * When each slide starts with the file played once, from how its tune repeats:
 * the first slides whose music comes one after another in the file. A slide
 * the file has no music left for never goes up: it shares the start of the
 * next one that has, or the end of the file.
 */
export function timesPlayedOnce(
  timing: VerseTiming,
  fileSeconds: number,
): number[] {
  let earliest = 0
  const starts = timing.times.map((time) => {
    const start = fileSecondAt(timing, time)
    if (start < earliest || start > fileSeconds - LAST_CHORD_SECONDS) {
      return null
    }
    earliest = start + SHORTEST_SLIDE_SECONDS
    return start
  })
  return starts.map(
    (start, i) =>
      start ?? starts.slice(i).find((next) => next !== null) ?? fileSeconds,
  )
}
