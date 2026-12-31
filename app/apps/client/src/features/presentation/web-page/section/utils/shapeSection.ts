import type { WebPageSection } from '../../types'

interface Point {
  x: number
  y: number
}

/** Which edges a hand holds: -1 the left or top one, 1 the other, 0 neither. */
export interface Grip {
  x: -1 | 0 | 1
  y: -1 | 0 | 1
}

/** A section thinner than this shows nothing (the server's parseWebPageSection.ts). */
const THINNEST = 0.03

const within = (value: number, least = 0, most = 1) =>
  Math.min(most, Math.max(least, value))

/** From one corner to the other, whichever way it was drawn. */
export function sectionBetween(from: Point, to: Point): WebPageSection {
  const [left, right] = [within(from.x), within(to.x)].sort((a, b) => a - b)
  const [top, bottom] = [within(from.y), within(to.y)].sort((a, b) => a - b)
  return { x: left, y: top, width: right - left, height: bottom - top }
}

/** The whole of it goes along, as far as the page's edges. */
export const moveSection = (section: WebPageSection, by: Point) => ({
  ...section,
  x: within(section.x + by.x, 0, 1 - section.width),
  y: within(section.y + by.y, 0, 1 - section.height),
})

/** The edges held go along; past the opposite one they stop. */
export function resizeSection(
  { x, y, width, height }: WebPageSection,
  grip: Grip,
  by: Point,
): WebPageSection {
  const [left, right] = pullEdges(x, x + width, grip.x, by.x)
  const [top, bottom] = pullEdges(y, y + height, grip.y, by.y)
  return { x: left, y: top, width: right - left, height: bottom - top }
}

function pullEdges(
  from: number,
  to: number,
  held: Grip['x'],
  by: number,
): [number, number] {
  if (held < 0) return [within(from + by, 0, to - THINNEST), to]
  if (held > 0) return [from, within(to + by, from + THINNEST)]
  return [from, to]
}

/**
 * Not smaller than `smallest` lets it be, its shape kept, around where it was:
 * what a small drag drew.
 */
export function atLeast(
  section: WebPageSection,
  smallest: number,
): WebPageSection {
  const width = Math.max(section.width, THINNEST)
  const height = Math.max(section.height, THINNEST)
  const grow = Math.max(1, smallest / Math.max(width, height))
  const grown = { width: width * grow, height: height * grow }
  return moveSection(
    {
      x: section.x + (section.width - grown.width) / 2,
      y: section.y + (section.height - grown.height) / 2,
      ...grown,
    },
    { x: 0, y: 0 },
  )
}
