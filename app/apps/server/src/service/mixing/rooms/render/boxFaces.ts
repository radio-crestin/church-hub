import { shade } from './shade'
import { svgPolygon } from './svg'
import { add, centroid, dot, scale, sub, unit } from './vector'
import type { ViewCamera } from './viewCamera'
import type { Vec3 } from '../types'

/** Something to paint at a depth: the farthest are painted first. */
export interface Paint {
  depth: number
  svg: string
}

/** The faces of a box (its centre and three half axes) that look at the camera, shaded. */
export function boxFaces(
  view: ViewCamera,
  centre: Vec3,
  axes: [Vec3, Vec3, Vec3],
  color: string,
): Paint[] {
  const faces: { n: Vec3; pts: Vec3[] }[] = []
  for (const [a, b, c] of [
    [0, 1, 2],
    [1, 2, 0],
    [2, 0, 1],
  ] as const) {
    for (const s of [-1, 1]) {
      const corner = (u: number, v: number) =>
        add(add(add(centre, axes[a], s), axes[b], u), axes[c], v)
      faces.push({
        n: scale(axes[a], s),
        pts: [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)],
      })
    }
  }
  return faces
    .filter((f) => dot(f.n, sub(view.eye, centroid(f.pts))) > 0)
    .flatMap((f) => {
      const on = view.polygonOnScreen(f.pts)
      if (!on) return []
      const svg = svgPolygon(on.pts, {
        fill: shade(color, unit(f.n)),
        stroke: '#1a202c',
        'stroke-opacity': 0.6,
        'stroke-width': 1,
      })
      return [{ depth: on.depth, svg }]
    })
}
