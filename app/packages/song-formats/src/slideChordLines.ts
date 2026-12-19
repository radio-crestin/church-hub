import { slideWords } from './slideWords'

export interface ChordMapping {
  wordIndex: number
  chord: string
  /**
   * The letter of the word the chord starts on (its offset in the word, as
   * slideWords splits it); absent or 0: the word's first letter.
   */
  charIndex?: number
}

export interface ChordedWord {
  word: string
  /** Its position in the slide, as `ChordMapping.wordIndex` counts it */
  wordIndex: number
  chord?: string
  /** The letter the chord starts on (ChordMapping.charIndex), when not the first */
  charIndex?: number
}

/** A slide's lines, each word with the chord played on it (slideWords). */
export function slideChordLines(
  html: string,
  chords: ChordMapping[] | null | undefined,
): ChordedWord[][] {
  const chordAt = new Map((chords ?? []).map((c) => [c.wordIndex, c]))
  let wordIndex = 0
  return slideWords(html).map((line) => {
    const words = line.map((word) => {
      const mapping = chordAt.get(wordIndex)
      const charIndex = clampLetter(mapping?.charIndex, word)
      const chorded: ChordedWord = mapping
        ? {
            word,
            wordIndex,
            chord: mapping.chord,
            ...(charIndex > 0 ? { charIndex } : {}),
          }
        : { word, wordIndex }
      wordIndex++
      return chorded
    })
    // The line break takes a position too.
    wordIndex++
    return words
  })
}

/** The chord's letter in the word, when a later one than the first. */
function clampLetter(charIndex: number | undefined, word: string) {
  if (!charIndex || charIndex < 0) return 0
  return Math.min(charIndex, word.length - 1)
}
