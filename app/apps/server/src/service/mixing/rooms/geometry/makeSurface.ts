import { dot, length, newell, round, roundVec, scale, sub, v3 } from './vector'
import type { Surface, Vec3 } from '../types'

/** The points without repeated neighbours, unless that leaves fewer than 3. */
function dedupe(points: Vec3[]): Vec3[] {
  const out = points.filter(
    (p, i) => length(sub(p, points[(i + 1) % points.length]!)) > 1e-4,
  )
  return out.length >= 3 ? out : points
}

/** A compiled surface, its corners turned so its normal faces `inward` (when given), rounded to the millimetre. */
export function makeSurface(
  id: string,
  name: string,
  kind: Surface['kind'],
  points: Vec3[],
  inward: Vec3 | null,
  material: string | undefined,
  boundary = true,
): Surface {
  let pts = dedupe(points)
  let normal = newell(pts)
  const area = length(normal) / 2
  if (inward && dot(normal, inward) < 0) {
    pts = [...pts].reverse()
    normal = scale(normal, -1)
  }
  const unit = area > 0 ? scale(normal, 1 / (2 * area)) : v3(0, 0, 1)
  return {
    id,
    name,
    kind,
    points: pts.map(roundVec),
    normal: roundVec(unit),
    areaM2: round(area, 2),
    ...(material ? { material } : {}),
    boundary,
  }
}
