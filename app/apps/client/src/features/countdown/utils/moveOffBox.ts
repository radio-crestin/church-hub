import { boxesOverlap } from './boxesOverlap'
import type { Box } from './countdownLayout'

/**
 * `box` moved off `other`, `gap` away from it, inside `room`: up or down where
 * there is the room, so it stays centred or at its side, else to its left or
 * right. Where it was when they don't overlap, or when nowhere has the room.
 */
export function moveOffBox(box: Box, other: Box, gap: number, room: Box): Box {
  if (!boxesOverlap(box, other)) return box
  const below = { ...box, y: other.y + other.height + gap }
  const above = { ...box, y: other.y - gap - box.height }
  const left = { ...box, x: other.x - gap - box.width }
  const right = { ...box, x: other.x + other.width + gap }
  const nearestFirst = (a: Box, b: Box) =>
    Math.hypot(a.x - box.x, a.y - box.y) - Math.hypot(b.x - box.x, b.y - box.y)
  const moved = [
    ...[below, above].sort(nearestFirst),
    ...[left, right].sort(nearestFirst),
  ].find(
    ({ x, y }) =>
      x >= room.x &&
      y >= room.y &&
      x + box.width <= room.x + room.width &&
      y + box.height <= room.y + room.height,
  )
  return moved ?? box
}
