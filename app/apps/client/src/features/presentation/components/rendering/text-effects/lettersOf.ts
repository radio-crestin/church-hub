import type { TextUnit } from './cutIntoUnits'

/**
 * Scripts whose letters can be drawn apart. Arabic, Hebrew vowels, the Indic
 * scripts and others join or stack theirs, so those words stay whole.
 */
const SEPARABLE =
  /^[\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Common}\p{Script=Inherited}]*$/u

/** Missing in an old browser a shared screen may be watched on: words stay whole. */
const segmenter =
  'Segmenter' in Intl
    ? new Intl.Segmenter(undefined, { granularity: 'grapheme' })
    : null

/**
 * A word's letters where they are drawn (kerning included); null for a word
 * that moves whole: one with its own styling (a highlight), or in a script
 * whose letters join.
 */
export function lettersOf(word: HTMLElement): TextUnit[] | null {
  const text = word.firstChild
  if (
    !segmenter ||
    !(text instanceof Text) ||
    word.childNodes.length > 1 ||
    !SEPARABLE.test(text.data)
  ) {
    return null
  }
  const range = document.createRange()
  return [...segmenter.segment(text.data)].map(({ index, segment }) => {
    range.setStart(text, index)
    range.setEnd(text, index + segment.length)
    return {
      element: word,
      rect: range.getBoundingClientRect(),
      letter: segment,
    }
  })
}
