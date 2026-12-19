import { normalizeText } from '~/features/presentation/components/rendering/utils/normalizeText'
import type { LocalSlide } from '../types'

const NUMBERED = /^([VC])(\d+)$/

/** A slide's words, to tell a chorus sung again: case and punctuation aside. */
function wordsOf(slide: LocalSlide): string {
  return normalizeText(slide.content, true)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

/**
 * Each slide's label, the ones `isAuto` leaves to the song filled in: a slide
 * with the same words as another takes its label (a chorus sung again), one
 * whose words come again later is the next chorus (C1, C2, …), and any other
 * the next verse (V1, V2, …), numbered on from the labels before it and past
 * those set by hand.
 */
export function autoSlideLabels(
  slides: LocalSlide[],
  isAuto: (slide: LocalSlide) => boolean,
): string[] {
  const words = slides.map(wordsOf)
  const fixed = slides.map((slide) =>
    isAuto(slide) ? null : slide.label?.trim() || null,
  )
  const taken = new Set(fixed.filter((label) => label !== null))
  const counters = { V: 0, C: 0 }
  const next = (kind: 'V' | 'C') => {
    let n = counters[kind]
    do n += 1
    while (taken.has(`${kind}${n}`))
    counters[kind] = n
    taken.add(`${kind}${n}`)
    return `${kind}${n}`
  }
  const labelOfWords = new Map<string, string>()

  const sungAgain = (key: string, index: number): string | null => {
    if (!key) return null
    const same =
      labelOfWords.get(key) ??
      fixed.find((label, j) => label !== null && words[j] === key)
    if (same) return same
    return words.indexOf(key, index + 1) > index ? next('C') : null
  }

  return slides.map((_, index) => {
    const key = words[index]
    const label = fixed[index] ?? sungAgain(key, index) ?? next('V')
    const numbered = NUMBERED.exec(label)
    if (numbered) {
      const kind = numbered[1] as 'V' | 'C'
      counters[kind] = Math.max(counters[kind], Number(numbered[2]))
    }
    if (key && !labelOfWords.has(key)) labelOfWords.set(key, label)
    return label
  })
}
