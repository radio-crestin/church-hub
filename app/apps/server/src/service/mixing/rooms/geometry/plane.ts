import type { Point2, Vec3 } from '../types'

/** A ceiling plane: z = a + b·x + c·y. */
export interface Plane {
  a: number
  b: number
  c: number
}

/** A plane fitted through corners, and the corner furthest off it. */
export interface PlaneFit {
  plane: Plane
  worst: { index: number; offM: number }
}

type Row = [number, number, number]
type Matrix = [Row, Row, Row]

const det = ([k0, k1, k2]: Matrix) =>
  k0[0] * (k1[1] * k2[2] - k1[2] * k2[1]) -
  k0[1] * (k1[0] * k2[2] - k1[2] * k2[0]) +
  k0[2] * (k1[0] * k2[1] - k1[1] * k2[0])

const withColumn = ([x, y, z]: Row, col: number, value: number): Row =>
  col === 0 ? [value, y, z] : col === 1 ? [x, value, z] : [x, y, value]

/** The plane's height above floor point p. */
export const heightOn = (plane: Plane, p: Point2) =>
  plane.a + plane.b * p.x + plane.c * p.y

/** Least-squares plane through the outline corners, and how far the worst corner is off it; null when they are on one line. */
export function fitPlane(points: Vec3[]): PlaneFit | null {
  const n = points.length
  let sx = 0
  let sy = 0
  let sz = 0
  let sxx = 0
  let syy = 0
  let sxy = 0
  let sxz = 0
  let syz = 0
  for (const p of points) {
    sx += p.x
    sy += p.y
    sz += p.z
    sxx += p.x * p.x
    syy += p.y * p.y
    sxy += p.x * p.y
    sxz += p.x * p.z
    syz += p.y * p.z
  }
  const m: Matrix = [
    [n, sx, sy],
    [sx, sxx, sxy],
    [sy, sxy, syy],
  ]
  const rhs: Row = [sz, sxz, syz]
  const d = det(m)
  if (Math.abs(d) < 1e-9) return null
  const solve = (col: number) =>
    det([
      withColumn(m[0], col, rhs[0]),
      withColumn(m[1], col, rhs[1]),
      withColumn(m[2], col, rhs[2]),
    ]) / d
  const plane = { a: solve(0), b: solve(1), c: solve(2) }
  const offs = points.map((p) => Math.abs(heightOn(plane, p) - p.z))
  const index = offs.indexOf(Math.max(...offs))
  return { plane, worst: { index, offM: offs[index]! } }
}
