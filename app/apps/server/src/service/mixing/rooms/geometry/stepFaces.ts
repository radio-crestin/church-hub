import { makeSurface } from './makeSurface'
import { heightOn } from './plane'
import { lerp2 } from './polygon'
import type { Section } from './Section'
import { slug } from './slug'
import { MIN_STEP_M } from './tolerances'
import { v3 } from './vector'
import type { Point2, Surface } from '../types'

/**
 * The vertical face between sections s and o along p0→p1 (o lies on the
 * `outward` side of s), split where the two planes cross; none when they
 * meet at the same height.
 */
export function stepFaces(
  s: Section,
  o: Section,
  p0: Point2,
  p1: Point2,
  outward: Point2,
): Surface[] {
  const d0 = heightOn(o.plane, p0) - heightOn(s.plane, p0)
  const d1 = heightOn(o.plane, p1) - heightOn(s.plane, p1)
  if (Math.max(Math.abs(d0), Math.abs(d1)) < MIN_STEP_M) return []
  if (d0 * d1 < 0) {
    const cut = lerp2(p0, p1, d0 / (d0 - d1))
    return [
      ...stepFaces(s, o, p0, cut, outward),
      ...stepFaces(s, o, cut, p1, outward),
    ]
  }
  const higherIsOther = d0 + d1 > 0
  const [higher, lower] = higherIsOther ? [o, s] : [s, o]
  const inward = higherIsOther
    ? v3(outward.x, outward.y, 0)
    : v3(-outward.x, -outward.y, 0)
  const name = `step between ${s.spec.name} and ${o.spec.name}`
  const points = [
    v3(p0.x, p0.y, heightOn(s.plane, p0)),
    v3(p1.x, p1.y, heightOn(s.plane, p1)),
    v3(p1.x, p1.y, heightOn(o.plane, p1)),
    v3(p0.x, p0.y, heightOn(o.plane, p0)),
  ]
  const material =
    higher.spec.stepMaterial ??
    lower.spec.stepMaterial ??
    s.spec.material ??
    o.spec.material
  return [makeSurface(slug(name), name, 'step', points, inward, material)]
}
