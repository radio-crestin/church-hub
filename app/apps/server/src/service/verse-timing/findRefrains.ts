import type { TimedSlide } from './types'

const CHORUS_LABEL = /^C\d*$/i
/** "Refren:", "Cor:", "Chorus", "R:" at the head of the slide. */
const HEADING = /^\s*(?:(?:refren|chorus|refrain|cor)\b|r\s*\d*\s*:)/i

const wordsOf = (text: string) => text.toLowerCase().match(/\p{L}+/gu) ?? []

/**
 * Which slides are the song's refrain: labelled or headed so, or shown again
 * word for word, as a verse never is.
 */
export function findRefrains(slides: readonly TimedSlide[]): boolean[] {
  const words = slides.map((slide) => wordsOf(slide.text).join(' '))
  return slides.map(
    ({ label, text }, i) =>
      CHORUS_LABEL.test(label ?? '') ||
      HEADING.test(text) ||
      words.some((other, j) => j !== i && other !== '' && other === words[i]),
  )
}
