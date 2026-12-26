import { lettersOf } from './lettersOf'
import type { EffectUnit } from './textEffects'

/** One piece of the text that moves on its own. */
export interface TextUnit {
  /** The line or word it is, or the word it is a letter of */
  element: HTMLElement
  rect: DOMRect
  /** Set for one letter of the word */
  letter?: string
}

/**
 * Every unit is a layer the GPU draws, so a long text is cut into bigger ones:
 * at most this many letters, else words; at most this many words, else lines.
 */
const MOST_UNITS = { letter: 260, word: 140 } as const

const wordsOf = (element: HTMLElement): HTMLElement[] =>
  element.matches('[data-token]')
    ? [element]
    : [...element.querySelectorAll<HTMLElement>('[data-token]')]

const asUnit = (element: HTMLElement): TextUnit => ({
  element,
  rect: element.getBoundingClientRect(),
})

/**
 * Cuts the lines (or single words) coming in into the units an effect moves,
 * in reading order. Reads the layout only.
 */
export function cutIntoUnits(
  entering: HTMLElement[],
  unit: EffectUnit,
): TextUnit[] {
  const shown = entering.filter((element) => element.textContent?.trim())
  if (unit === 'line') return shown.map(asUnit)

  const words = shown.flatMap(wordsOf)
  // An underline runs on between its words: the line moves with it
  const underlined = words.some((word) => word.style.textDecorationLine)
  if (underlined || words.length > MOST_UNITS.word) return shown.map(asUnit)
  const letters = words.reduce(
    (sum, word) => sum + (word.textContent?.length ?? 0),
    0,
  )
  if (unit === 'word' || letters > MOST_UNITS.letter) return words.map(asUnit)

  return words.flatMap((word) => lettersOf(word) ?? [asUnit(word)])
}
