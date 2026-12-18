import { v3 } from '../geometry/vector'
import type { Vec3 } from '../types'

/** The direction from a target to a camera at this azimuth and elevation (x right, y toward the back, z up). */
export function orbitDirection(azimuthDeg: number, elevationDeg: number): Vec3 {
  const az = (azimuthDeg * Math.PI) / 180
  const el = (elevationDeg * Math.PI) / 180
  return v3(
    Math.sin(az) * Math.cos(el),
    Math.cos(az) * Math.cos(el),
    Math.sin(el),
  )
}
