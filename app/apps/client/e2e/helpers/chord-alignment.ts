import { expect, type Locator } from '@playwright/test'

export interface ChordOffset {
  chord: string
  word: string
  /** The chord's first letter's x minus its word's first letter's x, in px */
  dx: number
  /** The word's first letter's top, to tell its line */
  top: number
}

/**
 * Where each chord inside `root` is drawn against its word, measured on the
 * glyphs themselves (a Range over each text's first letter), not on the
 * boxes around them. Every chord view puts the chord and its word in one
 * column, the chord first and the word last.
 */
export async function chordOffsets(
  root: Locator,
  chordSelector: string,
): Promise<ChordOffset[]> {
  return root.evaluate((element, selector) => {
    const firstLetter = (node: Element) => {
      const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT)
      let text = walker.nextNode()
      while (text && !text.textContent?.trim()) text = walker.nextNode()
      if (!text) throw new Error(`no text in ${node.outerHTML}`)
      const start = text.textContent!.search(/\S/)
      const range = document.createRange()
      range.setStart(text, start)
      range.setEnd(text, start + 1)
      return range.getBoundingClientRect()
    }
    return [...element.querySelectorAll(selector)]
      .filter((chord) => chord.textContent?.trim())
      .map((chord) => {
        const word = chord.parentElement!.lastElementChild!
        const chordRect = firstLetter(chord)
        const wordRect = firstLetter(word)
        return {
          chord: chord.textContent!.trim(),
          word: word.textContent!.trim(),
          dx: chordRect.left - wordRect.left,
          top: wordRect.top,
        }
      })
  }, chordSelector)
}

/** Every chord starts on its word's first letter, within half a pixel. */
export async function expectChordsAligned(
  root: Locator,
  chordSelector: string,
  expected: Array<[chord: string, word: string]>,
): Promise<ChordOffset[]> {
  const offsets = await chordOffsets(root, chordSelector)
  expect(offsets.map(({ chord, word }) => [chord, word])).toEqual(expected)
  for (const offset of offsets) {
    expect
      .soft(Math.abs(offset.dx), `${offset.chord} over "${offset.word}"`)
      .toBeLessThan(0.5)
  }
  return offsets
}
