import { slideWords } from '@church-hub/song-formats'

import { buildOffsetMap } from './remapStyleRanges'
import type { ChordMapping } from '../types'

/**
 * Moves a slide's chords onto its corrected words, so fixing a typo or adding
 * a word keeps every chord over the word it was on rather than sliding along
 * by word count. The two texts are aligned character by character (the way
 * the styling is), and each chord follows its word's first letter; a chord
 * whose word was deleted moves to the next word left.
 */
export function remapChords(
  chords: ChordMapping[],
  beforeHtml: string,
  afterHtml: string,
): ChordMapping[] {
  if (chords.length === 0) return []
  const before = wordLayout(slideTokens(beforeHtml))
  const after = wordLayout(slideTokens(afterHtml))
  if (after.starts.length === 0) return []
  const map = buildOffsetMap(before.text, after.text)

  const taken = new Set<number>()
  const moved: ChordMapping[] = []
  for (const { wordIndex, chord, charIndex } of chords) {
    const start = before.starts[wordIndex]
    if (start === undefined) continue
    const target = wordAt(after, map[start])
    if (target === null || taken.has(target)) continue
    taken.add(target)
    // A chord on a later letter follows that letter, inside its word.
    const letter = charIndex ? map[start + charIndex] - after.starts[target] : 0
    const inWord = Math.min(letter, after.words[target].length - 1)
    moved.push(
      inWord > 0
        ? { wordIndex: target, chord, charIndex: inWord }
        : { wordIndex: target, chord },
    )
  }
  return moved.sort((a, b) => a.wordIndex - b.wordIndex)
}

/** The slide's words, with a `'\n'` token taking each line break's position. */
function slideTokens(html: string): string[] {
  return slideWords(html).flatMap((line, i) => (i > 0 ? ['\n', ...line] : line))
}

interface WordLayout {
  text: string
  starts: number[]
  words: string[]
}

/** The words joined by spaces, with where each one starts. */
function wordLayout(words: string[]): WordLayout {
  const starts: number[] = []
  let text = ''
  for (const word of words) {
    if (text) text += ' '
    starts.push(text.length)
    text += word
  }
  return { text, starts, words }
}

/** The word (never a line break) at or after this offset. */
function wordAt(layout: WordLayout, offset: number): number | null {
  for (let i = 0; i < layout.starts.length; i += 1) {
    const end = layout.starts[i] + layout.words[i].length
    if (end > offset && layout.words[i] !== '\n') return i
  }
  for (let i = layout.words.length - 1; i >= 0; i -= 1) {
    if (layout.words[i] !== '\n') return i
  }
  return null
}
