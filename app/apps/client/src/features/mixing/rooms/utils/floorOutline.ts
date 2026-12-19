import type { Point2, Room } from '../types'

/** The room's floor: the 3D model's outline, else the rectangle of its dimensions, else none. */
export function floorOutline(room: Room): Point2[] | null {
  if (room.geometry) return room.geometry.floor
  const d = room.dimensions
  if (!d) return null
  return [
    { x: 0, y: 0 },
    { x: d.width, y: 0 },
    { x: d.width, y: d.length },
    { x: 0, y: d.length },
  ]
}
