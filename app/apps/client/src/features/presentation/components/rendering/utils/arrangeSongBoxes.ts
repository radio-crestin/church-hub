import { calculatePixelBounds, type PixelBounds } from './styleUtils'
import type { NextSlideSectionConfig, TextElementConfig } from '../../../types'

type Placed = Pick<TextElementConfig, 'constraints' | 'size'>

/**
 * Where a song's words and title are drawn, so that nothing runs over anything:
 * the title moves out of the next-slide strip, and the words end before both.
 * The strip counts even while it has nothing to show, so the title doesn't
 * jump on the last slide.
 */
export function arrangeSongBoxes(
  elements: {
    words: Placed
    /** Only a title that shows */
    title: Placed | undefined
    strip: NextSlideSectionConfig | null | undefined
  },
  screen: { width: number; height: number },
): { words: PixelBounds; title: PixelBounds | undefined } {
  const boundsOf = ({ constraints, size }: Placed) =>
    calculatePixelBounds(constraints, size, screen.width, screen.height)

  const strip =
    elements.strip?.enabled && !elements.strip.hidden
      ? boundsOf(elements.strip)
      : undefined
  const title =
    elements.title && moveOutOf(boundsOf(elements.title), strip, screen.height)
  return {
    words: endBefore(endBefore(boundsOf(elements.words), strip), title),
    title,
  }
}

function overlap(a: PixelBounds, b: PixelBounds): boolean {
  return (
    a.x < b.x + b.width &&
    b.x < a.x + a.width &&
    a.y < b.y + b.height &&
    b.y < a.y + a.height
  )
}

/** The box right above the strip, or right below one at the top. */
function moveOutOf(
  box: PixelBounds,
  strip: PixelBounds | undefined,
  screenHeight: number,
): PixelBounds {
  if (!strip || !overlap(box, strip)) return box
  const stripBottom = strip.y + strip.height
  const above = strip.y
  const below = screenHeight - stripBottom
  // The strip leaves no side with room for the box.
  if (Math.max(above, below) < box.height) return box
  return { ...box, y: above >= below ? above - box.height : stripBottom }
}

/**
 * The words' box without the part the other one sits in. They keep its larger
 * side: above one at the bottom, below one at the top. A box beside the words
 * changes nothing.
 */
function endBefore(
  words: PixelBounds,
  other: PixelBounds | undefined,
): PixelBounds {
  if (!other || !overlap(words, other)) return words
  const otherBottom = other.y + other.height
  const above = other.y - words.y
  const below = words.y + words.height - otherBottom
  // The other box covers the words' whole height: no side is left to keep.
  if (above <= 0 && below <= 0) return words
  return above >= below
    ? { ...words, height: above }
    : { ...words, y: otherBottom, height: below }
}
