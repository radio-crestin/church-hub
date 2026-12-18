import { pointInPolygon } from './polygon'
import type { Section } from './Section'
import type { Point2 } from '../types'

const where = (pts: Point2[]) => {
  const x = pts.reduce((s, p) => s + p.x, 0) / pts.length
  const y = pts.reduce((s, p) => s + p.y, 0) / pts.length
  return `around x=${x.toFixed(2)}, y=${y.toFixed(2)}`
}

/** Samples the floor: every point must be under exactly one ceiling section. */
export function coverageProblems(
  floor: Point2[],
  sections: Section[],
  floorArea: number,
): string[] {
  const xs = floor.map((p) => p.x)
  const ys = floor.map((p) => p.y)
  const step = Math.max(0.03, Math.sqrt(floorArea) / 120)
  const gaps: Point2[] = []
  const overlaps: Point2[] = []
  for (let x = Math.min(...xs) + step * 0.437; x < Math.max(...xs); x += step) {
    for (
      let y = Math.min(...ys) + step * 0.611;
      y < Math.max(...ys);
      y += step
    ) {
      const p = { x, y }
      if (!pointInPolygon(p, floor)) continue
      const count = sections.filter((s) => pointInPolygon(p, s.outline)).length
      if (count === 0) gaps.push(p)
      if (count > 1) overlaps.push(p)
    }
  }
  const cell = step * step
  const limit = Math.max(0.05, 0.005 * floorArea)
  const problems: string[] = []
  if (gaps.length * cell > limit) {
    problems.push(
      `${(gaps.length * cell).toFixed(2)} m² of floor has no ceiling section above it (${where(gaps)}): the sections must cover the whole floor`,
    )
  }
  if (overlaps.length * cell > limit) {
    problems.push(
      `ceiling sections overlap over ${(overlaps.length * cell).toFixed(2)} m² (${where(overlaps)}): each floor point needs exactly one section`,
    )
  }
  return problems
}
