import { fitPlane } from './plane'
import { distanceToOutline, pointInPolygon, signedArea } from './polygon'
import type { Section } from './Section'
import {
  EDGE_TOLERANCE_M,
  LOW_CEILING_M,
  PLANE_TOLERANCE_M,
} from './tolerances'
import type { CeilingSection, Point2 } from '../types'

/**
 * Checks one ceiling section against the floor (enough corners, flat, above
 * the floor and inside its outline), adding to `problems` and `warnings`;
 * null when it has no plane at all.
 */
export function ceilingSection(
  spec: CeilingSection,
  floor: Point2[],
  problems: string[],
  warnings: string[],
): Section | null {
  const label = `ceiling section "${spec.name}"`
  if (spec.outline.length < 3) {
    problems.push(`${label} needs at least 3 corners`)
    return null
  }
  const fit = fitPlane(spec.outline)
  if (!fit) {
    problems.push(`${label}: its corners are on one line`)
    return null
  }
  if (fit.worst.offM > PLANE_TOLERANCE_M) {
    const corner = spec.outline[fit.worst.index]!
    problems.push(
      `${label} is not flat: corner ${fit.worst.index} (x=${corner.x}, y=${corner.y}, z=${corner.z}) is ` +
        `${(fit.worst.offM * 100).toFixed(0)} cm off the plane through the others. Split it into flat pieces (a triangle is always flat) or fix the heights.`,
    )
  }
  spec.outline.forEach((p, i) => {
    if (p.z <= 0.5) {
      problems.push(`${label}: corner ${i} is only ${p.z} m above the floor`)
    }
    const xy = { x: p.x, y: p.y }
    if (
      !pointInPolygon(xy, floor) &&
      distanceToOutline(xy, floor) > EDGE_TOLERANCE_M
    ) {
      problems.push(
        `${label}: corner ${i} (x=${p.x}, y=${p.y}) is outside the floor outline`,
      )
    }
  })
  const lowest = Math.min(...spec.outline.map((p) => p.z))
  if (lowest < LOW_CEILING_M) {
    warnings.push(`${label} comes down to ${lowest.toFixed(2)} m`)
  }
  const outline = spec.outline.map((p) => ({ x: p.x, y: p.y }))
  return { spec, outline, plane: fit.plane, ccw: signedArea(outline) > 0 }
}
