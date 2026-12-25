import type { TextUnit } from './cutIntoUnits'
import type { OverlayFrame } from './overlayFrame'

/** Room around a masked word for its shadow, in em; none below its line. */
const MASK_ROOM = 0.5
const MASK_ROOM_BELOW = 0.08

function box(left: number, top: number): HTMLElement {
  const element = document.createElement('span')
  Object.assign(element.style, {
    position: 'absolute',
    left: `${left}px`,
    top: `${top}px`,
    whiteSpace: 'pre',
  })
  return element
}

const placeIn = (rect: DOMRect, frame: OverlayFrame) => ({
  left: (rect.left - frame.left) / frame.scale,
  top: (rect.top - frame.top) / frame.scale,
})

/** A letter over its place in the word, on the word's own line box. */
export function drawLetter(
  letter: string,
  rect: DOMRect,
  wordRect: DOMRect,
  frame: OverlayFrame,
): HTMLElement {
  const element = box(placeIn(rect, frame).left, placeIn(wordRect, frame).top)
  element.textContent = letter
  return element
}

/**
 * A word or letter out of focus, over its place: only its shadow is drawn, so
 * the blur is worked out once and the GPU then just fades the picture of it.
 */
export function drawBlurred(
  { element, rect, letter }: TextUnit,
  wordRect: DOMRect,
  blurEm: number,
  frame: OverlayFrame,
): HTMLElement {
  const place = placeIn(wordRect, frame)
  const { color, fontWeight, fontStyle } = getComputedStyle(element)
  const blurred =
    letter === undefined
      ? box(place.left, place.top)
      : drawLetter(letter, rect, wordRect, frame)
  blurred.textContent = letter ?? element.textContent
  // A shadow's blur is twice the deviation a blur filter names
  Object.assign(blurred.style, {
    fontWeight,
    fontStyle,
    color: 'transparent',
    webkitTextStrokeWidth: '0',
    textShadow: `0 0 ${2 * blurEm}em ${color}`,
  })
  return blurred
}

/**
 * A word that rises from behind the edge it stands on: a still box that cuts
 * off what is below the line, and in it the copy of the word that moves.
 */
export function drawMaskedWord(
  { element, rect }: TextUnit,
  frame: OverlayFrame,
): { mask: HTMLElement; word: HTMLElement } {
  const { left, top } = placeIn(rect, frame)
  const room = MASK_ROOM * frame.fontSize
  const mask = box(left - room, top - room)
  Object.assign(mask.style, {
    overflow: 'hidden',
    width: `${rect.width / frame.scale + 2 * room}px`,
    height: `${rect.height / frame.scale + room + MASK_ROOM_BELOW * frame.fontSize}px`,
  })
  const word = element.cloneNode(true) as HTMLElement
  // A whole line keeps its width, so it stays aligned and wraps as it did
  const isLine = element.matches('[data-line]')
  word.removeAttribute(isLine ? 'data-line' : 'data-token')
  Object.assign(word.style, {
    position: 'absolute',
    left: `${room}px`,
    top: `${room}px`,
    ...(isLine
      ? { width: `${rect.width / frame.scale}px` }
      : { whiteSpace: 'pre' }),
  })
  mask.append(word)
  return { mask, word }
}
