import type { TextUnit } from './cutIntoUnits'
import { drawBlurred, drawLetter, drawMaskedWord } from './drawApart'
import type { OverlayFrame } from './overlayFrame'
import type { TextEffect } from './textEffects'

interface DrawnUnits {
  /** The element that moves for each unit */
  elements: HTMLElement[]
  /** The text's own words the overlay draws instead */
  replaced: Set<HTMLElement>
  /** The blurred copy each unit clears out of; none for a whole line */
  blurred: (HTMLElement | null)[]
  /** What to add to the overlay */
  apart: HTMLElement[]
}

/**
 * The element that moves for each unit: the text's own line or word, or, for a
 * letter and a masked word, one drawn apart over its place.
 */
export function drawUnits(
  units: TextUnit[],
  { masked, blur }: Pick<TextEffect, 'masked' | 'blur'>,
  frame: OverlayFrame,
): DrawnUnits {
  const wordRects = new Map(
    units
      .filter(({ letter }) => letter !== undefined)
      .map(({ element }) => [element, null as DOMRect | null]),
  )
  for (const word of wordRects.keys()) {
    wordRects.set(word, word.getBoundingClientRect())
  }

  const replaced = new Set<HTMLElement>()
  const apart: HTMLElement[] = []
  const blurred = units.map((unit) => {
    if (!blur || unit.element.matches('[data-line]')) return null
    const wordRect = wordRects.get(unit.element) ?? unit.rect
    return drawBlurred(unit, wordRect, blur, frame)
  })
  const elements = units.map((unit) => {
    const { element, rect, letter } = unit
    if (letter !== undefined) {
      const line = wordRects.get(element) ?? rect
      const drawn = drawLetter(letter, rect, line, frame)
      replaced.add(element)
      apart.push(drawn)
      return drawn
    }
    if (masked) {
      const { mask, word } = drawMaskedWord(unit, frame)
      replaced.add(element)
      apart.push(mask)
      return word
    }
    return element
  })
  const copies = blurred.filter((copy) => copy !== null)
  return { elements, blurred, replaced, apart: [...copies, ...apart] }
}
