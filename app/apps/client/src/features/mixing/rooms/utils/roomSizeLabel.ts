import type { Room } from '../types'

/** "11.0 × 8.0 × 4.5 m" (length × width × height), or null with no size. */
export function roomSizeLabel(room: Room): string | null {
  const d = room.dimensions
  if (!d) return null
  return `${[d.length, d.width, d.height].map((n) => n.toFixed(1)).join(' × ')} m`
}
