import { makeSurface } from './makeSurface'
import { PLANE_TOLERANCE_M } from './tolerances'
import { dot, length, newell, scale, sub, v3 } from './vector'
import type { ExtraSurface, Surface } from '../types'

/** An extra surface (desk, glass) compiled, adding to `problems` what is wrong with it; null when it has no shape. */
export function extraSurface(
  spec: ExtraSurface,
  problems: string[],
): Surface | null {
  if (spec.points.length < 3) {
    problems.push(`extra surface "${spec.name}" needs at least 3 corners`)
    return null
  }
  const normal = newell(spec.points)
  const area = length(normal) / 2
  if (area < 1e-3) {
    problems.push(`extra surface "${spec.name}" has no area`)
    return null
  }
  const unit = scale(normal, 1 / (2 * area))
  const sum = spec.points.reduce(
    (s, p) => v3(s.x + p.x, s.y + p.y, s.z + p.z),
    v3(0, 0, 0),
  )
  const c = scale(sum, 1 / spec.points.length)
  const off = Math.max(
    ...spec.points.map((p) => Math.abs(dot(sub(p, c), unit))),
  )
  if (off > PLANE_TOLERANCE_M) {
    problems.push(
      `extra surface "${spec.name}" is not flat (a corner is ${(off * 100).toFixed(0)} cm off its plane)`,
    )
  }
  return makeSurface(
    spec.id,
    spec.name,
    'extra',
    spec.points,
    null,
    spec.material,
    false,
  )
}
