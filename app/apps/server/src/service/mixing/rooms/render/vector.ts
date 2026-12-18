import { dot, v3 } from '../geometry/vector'
import type { Vec3 } from '../types'

export { dot, scale, sub } from '../geometry/vector'

/** The vectors the pictures need besides the geometry's own. */
export const add = (a: Vec3, b: Vec3, k = 1) =>
  v3(a.x + b.x * k, a.y + b.y * k, a.z + b.z * k)

export const cross = (a: Vec3, b: Vec3) =>
  v3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x)

export const unit = (a: Vec3) => {
  const l = Math.sqrt(dot(a, a))
  return v3(a.x / l, a.y / l, a.z / l)
}

export const centroid = (pts: Vec3[]) =>
  v3(
    pts.reduce((s, p) => s + p.x, 0) / pts.length,
    pts.reduce((s, p) => s + p.y, 0) / pts.length,
    pts.reduce((s, p) => s + p.z, 0) / pts.length,
  )
