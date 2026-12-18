import { breakpoints } from './breakpoints'
import { makeSurface } from './makeSurface'
import { nextPoint } from './nextPoint'
import { heightOn } from './plane'
import { lerp2 } from './polygon'
import type { Section } from './Section'
import { sectionAt } from './sectionAt'
import { slug } from './slug'
import { PROBE_M } from './tolerances'
import { v3 } from './vector'
import { wallName } from './wallName'
import type { Point2, RoomGeometryInput, Surface, Vec3 } from '../types'

/**
 * One wall per edge of the counter-clockwise floor, its top following the
 * ceiling above it; specs[i] belongs to edge i of the floor as given (before
 * it was made counter-clockwise).
 */
export function roomWalls(
  floor: Point2[],
  sections: Section[],
  specs: RoomGeometryInput['walls'],
  reversed: boolean,
): Surface[] {
  const n = floor.length
  return floor.map((a, i) => {
    const b = nextPoint(floor, i)
    const len = Math.hypot(b.x - a.x, b.y - a.y)
    const inward = { x: -(b.y - a.y) / len, y: (b.x - a.x) / len }
    const ts = breakpoints(a, b, sections)
    const top: Vec3[] = []
    for (let k = 0; k < ts.length - 1; k++) {
      const p0 = lerp2(a, b, ts[k]!)
      const p1 = lerp2(a, b, ts[k + 1]!)
      const mid = lerp2(p0, p1, 0.5)
      const section = sectionAt(sections, {
        x: mid.x + inward.x * PROBE_M,
        y: mid.y + inward.y * PROBE_M,
      })
      if (!section) continue
      top.push(
        v3(p0.x, p0.y, heightOn(section.plane, p0)),
        v3(p1.x, p1.y, heightOn(section.plane, p1)),
      )
    }
    const spec = specs?.[reversed ? (2 * n - 2 - i) % n : i]
    const name = spec?.name || wallName(inward)
    const points = [v3(a.x, a.y, 0), v3(b.x, b.y, 0), ...top.reverse()]
    return makeSurface(
      slug(name),
      name,
      'wall',
      points,
      v3(inward.x, inward.y, 0),
      spec?.material,
    )
  })
}
