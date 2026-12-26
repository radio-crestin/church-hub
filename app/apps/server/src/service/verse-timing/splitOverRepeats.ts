import { lengthOf, nextPart } from './planParts'
import type { MidiMusic, PlayedPart, VerseTiming } from './types'

const sum = (values: readonly number[]) => values.reduce((a, b) => a + b, 0)

/**
 * The whole file as often as a person said, its slides shared between the
 * repeats and, in each, by how much is sung on them (`syllables`). With more
 * repeats than slides, the last slide stays up.
 */
export function splitOverRepeats(
  syllables: readonly number[],
  repeats: number,
  { duration, tempos }: MidiMusic,
): VerseTiming {
  const perRepeat = Math.max(1, syllables.length / repeats)
  const parts: PlayedPart[] = []
  const times: number[] = []
  for (let repeat = 0; repeat < repeats; repeat++) {
    const next = nextPart(parts.at(-1), 0, duration, tempos)
    parts.push(next.part)
    const shares = syllables.slice(
      Math.round(repeat * perRepeat),
      Math.round((repeat + 1) * perRepeat),
    )
    shares.forEach((_, i) => {
      const before = sum(shares.slice(0, i)) / Math.max(1, sum(shares))
      times.push(i === 0 ? next.slideTime : next.part.at + before * duration)
    })
  }
  return { parts, seconds: lengthOf(parts), times }
}
