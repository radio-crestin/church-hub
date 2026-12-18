import { nextPoint } from './nextPoint'
import type { Vec3 } from '../types'

/** A 3D point or vector. */
export const v3 = (x: number, y: number, z: number): Vec3 => ({ x, y, z })

/** a − b. */
export const sub = (a: Vec3, b: Vec3) => v3(a.x - b.x, a.y - b.y, a.z - b.z)

/** Dot product. */
export const dot = (a: Vec3, b: Vec3) => a.x * b.x + a.y * b.y + a.z * b.z

/** Euclidean length. */
export const length = (a: Vec3) => Math.sqrt(dot(a, a))

/** a · k. */
export const scale = (a: Vec3, k: number) => v3(a.x * k, a.y * k, a.z * k)

/** n rounded to `digits` decimals (millimetres by default). */
export const round = (n: number, digits = 3) => Number(n.toFixed(digits))

/** A point rounded to the millimetre. */
export const roundVec = (p: Vec3): Vec3 =>
  v3(round(p.x), round(p.y), round(p.z))

/** Newell's method: a vector normal to the polygon whose length is twice its area. */
export function newell(points: Vec3[]): Vec3 {
  let x = 0
  let y = 0
  let z = 0
  points.forEach((p, i) => {
    const q = nextPoint(points, i)
    x += (p.y - q.y) * (p.z + q.z)
    y += (p.z - q.z) * (p.x + q.x)
    z += (p.x - q.x) * (p.y + q.y)
  })
  return v3(x, y, z)
}
