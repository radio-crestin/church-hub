import { sungLines } from './sungLines'
import type { MidiMusic, TimedSlide } from './types'

/** How many letters of a slide's beginning are looked for in the words. */
const LOOKED_FOR = 24
/** The share of letter pairs that must agree: spelling differs a little. */
const LEAST_ALIKE = 0.7
/** A file with fewer letters than this carries credits, not the song. */
const FEWEST_LETTERS = 40

const lettersOf = (text: string) =>
  text
    .normalize('NFD')
    .toLowerCase()
    .replace(/[^a-z]/g, '')

function pairsOf(letters: string): Set<string> {
  return new Set(
    Array.from({ length: Math.max(0, letters.length - 1) }, (_, i) =>
      letters.slice(i, i + 2),
    ),
  )
}

/**
 * When each slide starts by the words a karaoke file carries, looking for the
 * slide's beginning in them, one after the other. Null when the file has no
 * words or a slide isn't in them.
 */
export function findSungWords(
  music: MidiMusic,
  slides: readonly TimedSlide[],
): number[] | null {
  let words = ''
  const startOf: number[] = []
  for (const lyric of music.lyrics) {
    const letters = lettersOf(lyric.text)
    for (let i = 0; i < letters.length; i++) startOf.push(lyric.start)
    words += letters
  }
  if (words.length < FEWEST_LETTERS) return null

  const starts: number[] = []
  let from = 0
  for (const slide of slides) {
    const letters = lettersOf(sungLines(slide.text, 'none').join(' '))
    const beginning = letters.slice(0, LOOKED_FOR)
    if (beginning.length < 2) return null
    const pairs = pairsOf(beginning)
    let found = -1
    let alike = 0
    for (let at = from; at + beginning.length <= words.length; at++) {
      // The first letters agree, so a match starts where the slide does.
      if (words[at] !== beginning[0]) continue
      const here = pairsOf(words.slice(at, at + beginning.length))
      let shared = 0
      for (const pair of pairs) if (here.has(pair)) shared++
      const share = shared / pairs.size
      if (share > alike) {
        found = at
        alike = share
        if (share === 1) break
      }
    }
    if (alike < LEAST_ALIKE) return null
    starts.push(startOf[found] as number)
    // Past most of the slide: its own lines may repeat its beginning.
    from = found + Math.max(1, Math.floor(letters.length * 0.6))
  }
  return starts
}
