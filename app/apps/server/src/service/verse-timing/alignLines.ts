import type { MidiNote } from './types'

/** A sung line to place on the tune. */
export interface SungLine {
  syllables: number
  startsSlide: boolean
}

export interface Alignment {
  /** The note each line starts on. */
  startNotes: number[]
  /** Per line; lower fits better. */
  cost: number
}

/** The longest interlude between two lines, in notes. */
const MAX_LINE_NOTES = 260
/** What one line may cost at most, so an interlude is possible. */
const MAX_COST_BETWEEN_SLIDES = 5
const MAX_COST_WITHIN_SLIDE = 7
const MAX_COST_LAST = 1.5
/** How much a pause before a line counts, more where a slide starts. */
const PAUSE_WEIGHT = 1.2
const SLIDE_PAUSE_WEIGHT = 0.6
const INTRO_COST = 0.4

/** How long each note is waited for: held notes and rests end a line. */
function pausesBefore(notes: readonly MidiNote[]): number[] {
  const steps = notes.map((note, i) =>
    i === 0 ? 4 : note.start - (notes[i - 1] as MidiNote).start,
  )
  const median = [...steps].sort((a, b) => a - b)[steps.length >> 1] || 0.3
  return notes.map((note, i) => {
    const step = Math.log2((steps[i] as number) / median)
    const rest = i === 0 ? 2 : note.start - (notes[i - 1] as MidiNote).end
    return (
      Math.min(2, Math.max(0, step)) +
      Math.min(1, Math.max(0, rest) / (2 * median)) * 0.5
    )
  })
}

/** What a line of `syllables` costs on `count` notes, for every count. */
function lineCosts(
  syllables: number,
  maxNotes: number,
  cap: number,
  isLast: boolean,
) {
  const costs = new Float64Array(maxNotes + 1)
  for (let count = 0; count <= maxNotes; count++) {
    const extra = count - syllables
    // More notes than syllables is a melisma; fewer is a worse sign.
    const miss = (extra * extra) / (syllables * (extra > 0 ? 0.9 : 0.6))
    costs[count] =
      extra > 0 ? Math.min(miss, cap + (isLast ? 0 : extra * 0.004)) : miss
  }
  return costs
}

/**
 * Lays the lines on the tune, in order and all of them, each on about as many
 * notes as it has syllables and starting after a pause where it can.
 * `bonus[line][note]` favours starting a line on a note. Null when the tune is
 * too short for the lines.
 */
export function alignLines(
  notes: readonly MidiNote[],
  lines: readonly SungLine[],
  bonus?: readonly (Float64Array | null)[],
): Alignment | null {
  const noteCount = notes.length
  const pauses = pausesBefore(notes)
  let best = new Float64Array(noteCount + 1).fill(Number.POSITIVE_INFINITY)
  for (let note = 0; note < noteCount; note++) {
    const intro = note === 0 ? 0 : INTRO_COST + Math.min(3, note * 0.02)
    best[note] =
      intro -
      (pauses[note] as number) * PAUSE_WEIGHT -
      (bonus?.[0]?.[note] ?? 0)
  }

  const cameFrom: Int32Array[] = []
  for (const [i, line] of lines.entries()) {
    const next = lines[i + 1]
    const least = Math.max(1, Math.ceil(line.syllables * 0.5))
    const most = next ? MAX_LINE_NOTES : noteCount
    const cap = !next
      ? MAX_COST_LAST
      : next.startsSlide
        ? MAX_COST_BETWEEN_SLIDES
        : MAX_COST_WITHIN_SLIDE
    const costs = lineCosts(line.syllables, most, cap, !next)
    const ends = new Float64Array(noteCount + 1).fill(Number.POSITIVE_INFINITY)
    const from = new Int32Array(noteCount + 1).fill(-1)
    for (let start = 0; start + least <= noteCount; start++) {
      const before = best[start] as number
      if (before === Number.POSITIVE_INFINITY) continue
      const firstEnd = next ? start + least : noteCount
      const lastEnd = Math.min(noteCount, start + most)
      for (let end = firstEnd; end <= lastEnd; end++) {
        const cost = before + (costs[end - start] as number)
        if (cost < (ends[end] as number)) {
          ends[end] = cost
          from[end] = start
        }
      }
    }
    if (next) {
      const weight = PAUSE_WEIGHT + (next.startsSlide ? SLIDE_PAUSE_WEIGHT : 0)
      for (let note = 0; note < noteCount; note++) {
        ends[note] =
          (ends[note] as number) -
          (pauses[note] as number) * weight -
          (bonus?.[i + 1]?.[note] ?? 0)
      }
    }
    best = ends
    cameFrom.push(from)
  }

  const total = best[noteCount] as number
  if (total === Number.POSITIVE_INFINITY) return null
  const startNotes: number[] = []
  let note = noteCount
  for (const from of [...cameFrom].reverse()) {
    note = from[note] as number
    startNotes.unshift(note)
  }
  return { startNotes, cost: total / lines.length }
}
