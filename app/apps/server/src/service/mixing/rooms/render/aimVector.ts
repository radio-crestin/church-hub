import { v3 } from '../geometry/vector'
import type { Speaker, Vec3 } from '../types'

/** Where a speaker points, as a unit vector (aim 0 = +y, positive toward +x; tilt up positive). */
export function aimVector(s: Pick<Speaker, 'aimDeg' | 'tiltDeg'>): Vec3 {
  const aim = ((s.aimDeg ?? 0) * Math.PI) / 180
  const tilt = ((s.tiltDeg ?? 0) * Math.PI) / 180
  return v3(
    Math.sin(aim) * Math.cos(tilt),
    Math.cos(aim) * Math.cos(tilt),
    Math.sin(tilt),
  )
}
