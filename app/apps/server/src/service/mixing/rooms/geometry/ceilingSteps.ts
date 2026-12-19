import { breakpoints } from './breakpoints'
import { nextPoint } from './nextPoint'
import { distanceToOutline, lerp2 } from './polygon'
import type { Section } from './Section'
import { sectionAt } from './sectionAt'
import { stepFaces } from './stepFaces'
import { EDGE_TOLERANCE_M, PROBE_M } from './tolerances'
import type { Point2, Surface } from '../types'

const onFloorOutline = (a: Point2, b: Point2, floor: Point2[]) =>
  distanceToOutline(lerp2(a, b, 0.5), floor) < EDGE_TOLERANCE_M

/** Vertical faces where two ceiling sections meet at different heights, each made once. */
export function ceilingSteps(floor: Point2[], sections: Section[]): Surface[] {
  const out: Surface[] = []
  sections.forEach((s, i) => {
    const others = sections.filter((o) => o !== s)
    s.outline.forEach((a, k) => {
      const b = nextPoint(s.outline, k)
      if (onFloorOutline(a, b, floor)) return
      const len = Math.hypot(b.x - a.x, b.y - a.y)
      const sign = s.ccw ? 1 : -1
      const outward = {
        x: (sign * (b.y - a.y)) / len,
        y: (sign * -(b.x - a.x)) / len,
      }
      const ts = breakpoints(a, b, sections)
      for (let t = 0; t < ts.length - 1; t++) {
        const p0 = lerp2(a, b, ts[t]!)
        const p1 = lerp2(a, b, ts[t + 1]!)
        const mid = lerp2(p0, p1, 0.5)
        const other = sectionAt(others, {
          x: mid.x + outward.x * PROBE_M,
          y: mid.y + outward.y * PROBE_M,
        })
        if (!other || sections.indexOf(other) < i) continue
        out.push(...stepFaces(s, other, p0, p1, outward))
      }
    })
  })
  return out
}
