import { pointInPolygon } from './polygon'
import type { Point2, RoomGeometry } from '../types'

/** Ceiling height above a floor point, or null outside the floor. */
export function ceilingHeightAt(
  geometry: RoomGeometry,
  p: Point2,
): number | null {
  const ceiling = geometry.surfaces.find(
    (s) => s.kind === 'ceiling' && pointInPolygon(p, s.points),
  )
  if (!ceiling) return null
  const n = ceiling.normal
  const q = ceiling.points[0]!
  return q.z - (n.x * (p.x - q.x) + n.y * (p.y - q.y)) / n.z
}
