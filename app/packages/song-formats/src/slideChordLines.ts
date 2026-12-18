import { slideWords } from './slideWords'

export interface ChordMapping {
  wordIndex: number
  chord: string
}

export interface ChordedWord {
  word: string
  /** Its position in the slide, as `ChordMapping.wordIndex` counts it */
  wordIndex: number
  chord?: string
}

/** A slide's lines, each word with the chord played on it (slideWords). */
export function slideChordLines(
  html: string,
  chords: ChordMapping[] | null | undefined,
): ChordedWord[][] {
  const chordAt = new Map((chords ?? []).map((c) => [c.wordIndex, c.chord]))
  let wordIndex = 0
  return slideWords(html).map((line) => {
    const words = line.map((word) => {
      const chord = chordAt.get(wordIndex)
      const chorded: ChordedWord = chord
        ? { word, wordIndex, chord }
        : { word, wordIndex }
      wordIndex++
      return chorded
    })
    // The line break takes a position too.
    wordIndex++
    return words
  })
}
