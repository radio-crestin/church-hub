import { boxesOverlap } from './boxesOverlap'
import type { Box } from './countdownLayout'

/** The nearest to `start` of `places` that keeps `length` inside `from`-`to`. */
function nearestInside(
  start: number,
  places: number[],
  length: number,
  from: number,
  to: number,
): number | undefined {
  return places
    .filter((place) => place >= from && place + length <= to)
    .sort((a, b) => Math.abs(a - start) - Math.abs(b - start))[0]
}

/**
 * `box` moved off `other`, `gap` away from it, inside `room`: up or down where
 * there is the room, so it stays centred or at its side, else to its left or
 * right. Where it was when they don't overlap, or when nowhere has the room.
 */
export function moveOffBox(box: Box, other: Box, gap: number, room: Box): Box {
  if (!boxesOverlap(box, other)) return box
  const y = nearestInside(
    box.y,
    [other.y + other.height + gap, other.y - gap - box.height],
    box.height,
    room.y,
    room.y + room.height,
  )
  if (y !== undefined) return { ...box, y }
  const x = nearestInside(
    box.x,
    [other.x + other.width + gap, other.x - gap - box.width],
    box.width,
    room.x,
    room.x + room.width,
  )
  return x === undefined ? box : { ...box, x }
}
