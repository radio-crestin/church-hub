import { type Alignment, alignLines, type SungLine } from './alignLines'
import type { MidiNote } from './types'

/** How many notes tell whether the same tune comes again. */
const TUNE_NOTES = 10
const SAME_TUNE_BONUS = 2
const MAX_REFERENCES = 6

/** How alike the tune goes on from two notes, in pitch and length: 0 to 1. */
function tuneLikeness(notes: readonly MidiNote[], a: number, b: number) {
  let alike = 0
  let compared = 0
  for (let i = 1; i <= TUNE_NOTES; i++) {
    const [a0, a1] = [notes[a + i - 1], notes[a + i]]
    const [b0, b1] = [notes[b + i - 1], notes[b + i]]
    if (!a0 || !a1 || !b0 || !b1) break
    compared++
    if (a1.pitch - a0.pitch === b1.pitch - b0.pitch) alike += 0.6
    const lengths = Math.log2(
      (a1.start - a0.start + 0.02) / (b1.start - b0.start + 0.02),
    )
    if (Math.abs(lengths) < 0.35) alike += 0.4
  }
  return compared < 3 ? 0 : alike / TUNE_NOTES
}

/** Whether two slides have about the same syllables, line by line. */
export function haveSameShape(a: readonly number[], b: readonly number[]) {
  const sum = (lines: readonly number[]) => lines.reduce((x, y) => x + y, 0)
  return (
    a.length === b.length &&
    Math.abs(sum(a) - sum(b)) <= 0.12 * sum(a) &&
    a.every((count, i) => Math.abs(count - (b[i] as number)) <= 2)
  )
}

/** The slides sung to one tune (all the verses, all the choruses). */
function slidesByTune(slides: readonly number[][]): number[][] {
  const groups: number[][] = []
  slides.forEach((lines, i) => {
    const group = groups.find((g) =>
      haveSameShape(slides[g[0] as number] as number[], lines),
    )
    if (group) group.push(i)
    else groups.push([i])
  })
  return groups.filter((group) => group.length > 1)
}

/**
 * Finds the note each slide starts on (`slides`: the syllables of each line).
 * A second pass favours starting verses where the tune of another verse comes
 * again, trying a few of them as the reference.
 */
export function alignSlides(
  notes: readonly MidiNote[],
  slides: readonly number[][],
): { startNotes: number[]; cost: number } | null {
  const lines: SungLine[] = slides.flatMap((counts) =>
    counts.map((syllables, i) => ({ syllables, startsSlide: i === 0 })),
  )
  const firstLines: number[] = []
  slides.reduce((line, counts) => {
    firstLines.push(line)
    return line + counts.length
  }, 0)

  const plain = alignLines(notes, lines)
  if (!plain) return null
  let best: Alignment = plain

  const groups = slidesByTune(slides)
  const bonusFrom = new Map<number, Float64Array>()
  const likeTuneAt = (note: number) => {
    const known = bonusFrom.get(note)
    if (known) return known
    const bonus = Float64Array.from(notes, (_, other) => {
      const likeness = tuneLikeness(notes, note, other)
      return likeness > 0.5 ? likeness * SAME_TUNE_BONUS : 0
    })
    bonusFrom.set(note, bonus)
    return bonus
  }
  const largest = Math.max(0, ...groups.map((group) => group.length))
  let bestCost = Number.POSITIVE_INFINITY
  for (let pick = 0; pick < Math.min(largest, MAX_REFERENCES); pick++) {
    const bonus: (Float64Array | null)[] = lines.map(() => null)
    for (const group of groups) {
      const reference = group[pick % group.length] as number
      for (const slide of group) {
        const lineCount = (slides[slide] as number[]).length
        for (let i = 0; i < lineCount; i++) {
          const from = (firstLines[reference] as number) + i
          bonus[(firstLines[slide] as number) + i] = likeTuneAt(
            plain.startNotes[from] as number,
          )
        }
      }
    }
    const candidate = alignLines(notes, lines, bonus)
    if (candidate && candidate.cost < bestCost) {
      best = candidate
      bestCost = candidate.cost
    }
  }
  return {
    startNotes: firstLines.map((line) => best.startNotes[line] as number),
    cost: best.cost,
  }
}
