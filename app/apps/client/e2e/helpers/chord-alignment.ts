import { expect, type Locator } from '@playwright/test'

export interface ChordOffset {
  chord: string
  word: string
  /** The word's letter the chord starts on */
  letter: string
  /** The chord's first letter's x minus its letter's x, in px */
  dx: number
  /** The word's first letter's top, to tell its line */
  top: number
}

/**
 * Where each chord inside `root` is drawn against its letter, measured on the
 * glyphs themselves (a Range over each letter), not on the boxes around them.
 * Every chord view puts the chord in a row atop its word's column, the word
 * last; the chord's `data-chord-at` names the letter it starts on (0: the
 * word's first).
 */
export async function chordOffsets(
  root: Locator,
  chordSelector: string,
): Promise<ChordOffset[]> {
  return root.evaluate((element, selector) => {
    const letterAt = (node: Element, at: number) => {
      const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT)
      let text = walker.nextNode()
      while (text && !text.textContent?.trim()) text = walker.nextNode()
      if (!text) throw new Error(`no text in ${node.outerHTML}`)
      const start = at > 0 ? at : text.textContent!.search(/\S/)
      const range = document.createRange()
      range.setStart(text, start)
      range.setEnd(text, start + 1)
      return { rect: range.getBoundingClientRect(), letter: range.toString() }
    }
    return [...element.querySelectorAll<HTMLElement>(selector)]
      .filter((chord) => chord.textContent?.trim())
      .map((chord) => {
        const word = chord.parentElement!.parentElement!.lastElementChild!
        const at = Number(chord.dataset.chordAt ?? 0)
        const ofChord = letterAt(chord, 0)
        const ofWord = letterAt(word, at)
        return {
          chord: chord.textContent!.trim(),
          word: word.textContent!.trim(),
          letter: ofWord.letter,
          dx: ofChord.rect.left - ofWord.rect.left,
          top: ofWord.rect.top,
        }
      })
  }, chordSelector)
}

/**
 * Every chord starts on its letter (the word's first, or the one given),
 * within half a pixel.
 */
export async function expectChordsAligned(
  root: Locator,
  chordSelector: string,
  expected: Array<[chord: string, word: string, letter?: string]>,
): Promise<ChordOffset[]> {
  const offsets = await chordOffsets(root, chordSelector)
  expect(offsets.map(({ chord, word }) => [chord, word])).toEqual(
    expected.map(([chord, word]) => [chord, word]),
  )
  offsets.forEach((offset, i) => {
    const letter = expected[i][2]
    if (letter) expect.soft(offset.letter, offset.chord).toBe(letter)
    expect
      .soft(Math.abs(offset.dx), `${offset.chord} over "${offset.word}"`)
      .toBeLessThan(0.5)
  })
  return offsets
}
