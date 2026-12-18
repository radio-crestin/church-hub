import type { Point2 } from '../types'

export interface Bounds {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

/** The smallest box around the points. */
export function outlineBounds(points: Point2[]): Bounds {
  const xs = points.map((p) => p.x)
  const ys = points.map((p) => p.y)
  return {
    minX: Math.min(...xs),
    minY: Math.min(...ys),
    maxX: Math.max(...xs),
    maxY: Math.max(...ys),
  }
}
