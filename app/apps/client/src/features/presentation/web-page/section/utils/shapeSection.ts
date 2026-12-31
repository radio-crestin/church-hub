import {
  sectionAtLeast,
  THINNEST,
} from '../../../../../../../server/src/service/web-pages/sectionAtLeast'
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

const within = (value: number, least = 0, most = 1) =>
  Math.min(most, Math.max(least, value))

/**
 * From one corner to the other, whichever way it was drawn. Of a small drag it is
 * the smallest section there is, from that corner on.
 */
export function sectionBetween(
  from: Point,
  to: Point,
  smallest: number,
): WebPageSection {
  const [left, right] = [within(from.x), within(to.x)].sort((a, b) => a - b)
  const [top, bottom] = [within(from.y), within(to.y)].sort((a, b) => a - b)
  return sectionAtLeast(
    { x: left, y: top, width: right - left, height: bottom - top },
    smallest,
    { x: to.x < from.x ? 1 : 0, y: to.y < from.y ? 1 : 0 },
  )
}

/** The whole of it goes along, as far as the page's edges. */
export const moveSection = (section: WebPageSection, by: Point) => ({
  ...section,
  x: within(section.x + by.x, 0, 1 - section.width),
  y: within(section.y + by.y, 0, 1 - section.height),
})

/** The edges held go along, and stop where the section is as small as it can be. */
export function resizeSection(
  section: WebPageSection,
  grip: Grip,
  by: Point,
  smallest: number,
): WebPageSection {
  const pull = (leastWidth: number, leastHeight: number) => {
    const across = pullEdges(section.x, section.width, grip.x, by.x, leastWidth)
    const down = pullEdges(section.y, section.height, grip.y, by.y, leastHeight)
    return {
      x: across.from,
      y: down.from,
      width: across.size,
      height: down.size,
    }
  }
  const pulled = pull(THINNEST, THINNEST)
  if (Math.max(pulled.width, pulled.height) >= smallest) return pulled
  const isWidthHeld = grip.x && (!grip.y || pulled.width >= pulled.height)
  const held = isWidthHeld ? pull(smallest, THINNEST) : pull(THINNEST, smallest)
  return moveSection(held, { x: 0, y: 0 })
}

function pullEdges(
  from: number,
  size: number,
  held: Grip['x'],
  by: number,
  least: number,
) {
  const to = from + size
  if (held < 0) {
    const pulled = within(from + by, 0, to - least)
    return { from: pulled, size: to - pulled }
  }
  if (held > 0) return { from, size: within(to + by, from + least) - from }
  return { from, size }
}
