import type { WebPageSection } from './types'

/** The most a browser enlarges a page, in percent: a page's own zoom is part of it. */
export const LARGEST_ZOOM = 500

/** A section thinner than this shows nothing. */
export const THINNEST = 0.03

const MIDDLE = { x: 0.5, y: 0.5 }

/**
 * A section, its longer side no less than `smallest` of the page's: grown, its
 * shape kept, around the point of it that stays (0-1, its middle unless told).
 */
export function sectionAtLeast(
  section: WebPageSection,
  smallest: number,
  stays = MIDDLE,
): WebPageSection {
  const wide = Math.max(section.width, THINNEST)
  const high = Math.max(section.height, THINNEST)
  const grow = Math.max(1, smallest / Math.max(wide, high))
  const width = Math.min(1, wide * grow)
  const height = Math.min(1, high * grow)
  const inPage = (from: number, size: number) =>
    Math.min(1 - size, Math.max(0, from))
  return {
    x: inPage(section.x + (section.width - width) * stays.x, width),
    y: inPage(section.y + (section.height - height) * stays.y, height),
    width,
    height,
  }
}
