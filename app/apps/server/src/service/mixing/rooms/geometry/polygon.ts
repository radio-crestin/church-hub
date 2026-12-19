import { nextPoint } from './nextPoint'
import type { Point2 } from '../types'

/** The polygon's area, positive when its corners run counter-clockwise. */
export function signedArea(poly: Point2[]): number {
  return (
    poly.reduce((sum, p, i) => {
      const q = nextPoint(poly, i)
      return sum + p.x * q.y - q.x * p.y
    }, 0) / 2
  )
}

/** The polygon's centre of area. */
export function centroid2(poly: Point2[]): Point2 {
  const area = signedArea(poly)
  let cx = 0
  let cy = 0
  poly.forEach((p, i) => {
    const q = nextPoint(poly, i)
    const cross = p.x * q.y - q.x * p.y
    cx += (p.x + q.x) * cross
    cy += (p.y + q.y) * cross
  })
  return { x: cx / (6 * area), y: cy / (6 * area) }
}

/** Whether p lies inside the polygon (even-odd rule; z of 3D corners ignored). */
export function pointInPolygon(p: Point2, poly: Point2[]): boolean {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]!
    const b = poly[j]!
    if (
      a.y > p.y !== b.y > p.y &&
      p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x
    ) {
      inside = !inside
    }
  }
  return inside
}

/** Parameter t in [0, 1] of the closest point on segment a→b, and the distance to it. */
export function projectOnSegment(
  p: Point2,
  a: Point2,
  b: Point2,
): { t: number; distance: number } {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const t = Math.max(
    0,
    Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)),
  )
  return { t, distance: Math.hypot(a.x + t * dx - p.x, a.y + t * dy - p.y) }
}

/** Distance from p to the nearest edge of the polygon. */
export function distanceToOutline(p: Point2, poly: Point2[]): number {
  return Math.min(
    ...poly.map((a, i) => projectOnSegment(p, a, nextPoint(poly, i)).distance),
  )
}

/** Whether segments a→b and c→d cross each other (touching does not count). */
export function segmentsCross(
  a: Point2,
  b: Point2,
  c: Point2,
  d: Point2,
): boolean {
  const side = (p: Point2, q: Point2, r: Point2) =>
    Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x))
  return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0
}

/** The point at t along a→b. */
export const lerp2 = (a: Point2, b: Point2, t: number): Point2 => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
})
