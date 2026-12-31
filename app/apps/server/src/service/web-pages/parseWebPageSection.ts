import type { WebPageSection } from './types'

/** A section thinner than this shows nothing. */
const THINNEST = 0.02
/** What a drag's rounding may leave over the page's edge. */
const ROUNDING = 0.001

const within = (from: unknown, size: unknown) => {
  if (typeof from !== 'number' || typeof size !== 'number') return null
  if (!(from >= 0) || !(size >= THINNEST) || !(from + size <= 1 + ROUNDING)) {
    return null
  }
  return { from, size: Math.min(size, 1 - from) }
}

/** A section of a page, or null when it is none. */
export function parseWebPageSection(value: unknown): WebPageSection | null {
  if (!value || typeof value !== 'object') return null
  const { x, y, width, height } = value as Record<string, unknown>
  const across = within(x, width)
  const down = within(y, height)
  if (!across || !down) return null
  return {
    x: across.from,
    y: down.from,
    width: across.size,
    height: down.size,
  }
}
