import { projectOnSegment } from './polygon'
import type { Section } from './Section'
import { EDGE_TOLERANCE_M } from './tolerances'
import type { Point2 } from '../types'

/** Splits segment a→b where any section corner touches it; t values sorted, 0 and 1 included. */
export function breakpoints(
  a: Point2,
  b: Point2,
  sections: Section[],
): number[] {
  const ts = [0, 1]
  const span = Math.hypot(b.x - a.x, b.y - a.y)
  for (const s of sections) {
    for (const p of s.outline) {
      const { t, distance } = projectOnSegment(p, a, b)
      if (distance < EDGE_TOLERANCE_M) ts.push(t)
    }
  }
  ts.sort((x, y) => x - y)
  return ts.filter((t, i) => i === 0 || (t - ts[i - 1]!) * span > 1e-3)
}
