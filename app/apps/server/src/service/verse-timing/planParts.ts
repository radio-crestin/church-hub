import type { MidiTempo, PlayedPart, VerseTiming } from './types'

/** The music's breath before it goes on from another place: one beat. */
const SHORTEST_BREATH = 0.6
const LONGEST_BREATH = 1.2
/** The next verse goes up during the breath: people read, then sing. */
export const READ_AHEAD_SECONDS = 0.6

function breathAt(tempos: readonly MidiTempo[], second: number): number {
  const tempo = tempos.findLast(({ start }) => start < second) ?? tempos[0]
  return Math.min(
    LONGEST_BREATH,
    Math.max(SHORTEST_BREATH, tempo?.beatSeconds ?? LONGEST_BREATH),
  )
}

/** A part of the file after the ones before it, and when its slide goes up. */
export function nextPart(
  before: PlayedPart | undefined,
  from: number,
  to: number,
  tempos: readonly MidiTempo[],
): { part: PlayedPart; slideTime: number } {
  if (!before) return { part: { at: 0, from, to }, slideTime: 0 }
  const breath = breathAt(tempos, before.to)
  const at = before.at + before.to - before.from + breath
  return {
    part: { at, from, to },
    slideTime: at - Math.min(breath, READ_AHEAD_SECONDS),
  }
}

/** The length of the music, all its parts played. */
export function lengthOf(parts: readonly PlayedPart[]): number {
  const last = parts.at(-1)
  return last ? last.at + last.to - last.from : 0
}

/**
 * What plays so that each slide gets its section of the file (`sectionOf`,
 * one per slide; `starts`: the second each section starts at). Sections that
 * follow each other in the file play on as they are; wherever the next slide's
 * is another, or the file is over, a new part begins after a breath.
 */
export function planParts(
  starts: readonly number[],
  sectionOf: readonly number[],
  duration: number,
  tempos: readonly MidiTempo[],
): VerseTiming {
  const parts: PlayedPart[] = []
  const times: number[] = []
  sectionOf.forEach((section, slide) => {
    // The first section takes the file's intro with it.
    const from = section === 0 ? 0 : (starts[section] as number)
    const to = starts[section + 1] ?? duration
    const playing = parts.at(-1)
    if (playing && section === (sectionOf[slide - 1] as number) + 1) {
      playing.to = to
      times.push(playing.at + from - playing.from)
      return
    }
    const { part, slideTime } = nextPart(playing, from, to, tempos)
    parts.push(part)
    times.push(slideTime)
  })
  return { parts, seconds: lengthOf(parts), times }
}
