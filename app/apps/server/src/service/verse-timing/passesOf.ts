import type { PlayedPart } from './types'

/** The chord before has faded by then, and the next note hasn't begun. */
const STOPS_BEFORE_NEXT = 0.2

/** One time through a tune that plays again after it. */
export interface TunePass {
  /** The second its last note ends. */
  ends: number
  /** The second the music can stop at, before the tune starts over. */
  stopsAt: number
}

/** Whether the parts play every second of the file until `end`. */
function coversAll(parts: readonly PlayedPart[], end: number): boolean {
  const reached = [...parts]
    .sort((a, b) => a.from - b.from)
    .reduce((to, part) => (part.from > to ? to : Math.max(to, part.to)), 0)
  return reached >= end
}

/**
 * Each time a tune has played to its end and starts over, in order: a verse
 * with its refrain is one pass, however the parts are cut.
 */
export function passesOf(parts: readonly PlayedPart[]): TunePass[] {
  const fileEnd = Math.max(...parts.map((part) => part.to))
  const passes: TunePass[] = []
  let first = 0
  parts.forEach((part, i) => {
    const next = parts[i + 1]
    if (!next || !coversAll(parts.slice(first, i + 1), fileEnd)) return
    first = i + 1
    passes.push({
      ends: part.at + part.to - part.from,
      stopsAt: next.at - STOPS_BEFORE_NEXT,
    })
  })
  return passes
}
