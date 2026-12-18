import type { Point2, Surface } from '../types'

/**
 * The walls, floor and ceiling of a room known only by its floor outline and
 * height (no 3D model yet), as flat surfaces like a model's.
 */
export function boxSurfaces(floor: Point2[], height: number): Surface[] {
  const at = (p: Point2, z: number) => ({ x: p.x, y: p.y, z })
  const flat = (kind: 'floor' | 'ceiling', z: number): Surface => ({
    id: kind,
    name: kind,
    kind,
    points: floor.map((p) => at(p, z)),
    normal: { x: 0, y: 0, z: kind === 'floor' ? 1 : -1 },
    areaM2: 0,
    boundary: true,
  })
  const walls = floor.map((a, i): Surface => {
    const b = floor[(i + 1) % floor.length]
    return {
      id: `wall-${i}`,
      name: `wall-${i}`,
      kind: 'wall',
      points: [at(a, 0), at(b, 0), at(b, height), at(a, height)],
      normal: { x: -(b.y - a.y), y: b.x - a.x, z: 0 },
      areaM2: 0,
      boundary: true,
    }
  })
  return [flat('floor', 0), flat('ceiling', height), ...walls]
}
