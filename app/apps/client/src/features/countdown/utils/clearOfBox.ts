import type { Box } from './countdownLayout'

const area = ({ width, height }: Box) =>
  Math.max(0, width) * Math.max(0, height)

/** A centred box narrower than this part of itself stops being centred. */
const LEAST_CENTRED = 0.35

/**
 * The part of `box` that `other` leaves free: its largest side, so a slide's
 * words never run under the countdown shown over it. Words `centred` in it
 * stay where they were centred, unless too little room is left there.
 */
export function clearOfBox(box: Box, other: Box, centred = false): Box {
  const right = box.x + box.width
  const bottom = box.y + box.height
  const otherRight = other.x + other.width
  const otherBottom = other.y + other.height
  if (
    otherRight <= box.x ||
    other.x >= right ||
    otherBottom <= box.y ||
    other.y >= bottom
  ) {
    return box
  }
  const sides: Box[] = [
    { ...box, height: other.y - box.y },
    { ...box, y: otherBottom, height: bottom - otherBottom },
    { ...box, width: other.x - box.x },
    { ...box, x: otherRight, width: right - otherRight },
  ]
  const free = sides.reduce((a, b) => (area(b) > area(a) ? b : a))
  if (area(free) <= 0) return box
  if (!centred || free.width === box.width) return free
  const middle = box.x + box.width / 2
  const half = Math.min(middle - free.x, free.x + free.width - middle)
  return half * 2 < box.width * LEAST_CENTRED
    ? free
    : { ...free, x: middle - half, width: half * 2 }
}
