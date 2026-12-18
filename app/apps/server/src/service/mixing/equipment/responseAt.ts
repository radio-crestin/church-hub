import { interpolate } from './interpolate'
import type { ResponsePoint } from './types'

/** Level at a frequency, interpolated on log frequency and held flat beyond the curve's ends. */
export function responseAt(points: ResponsePoint[], hz: number): number {
  if (points.length === 0) return 0
  return interpolate(
    Math.log(hz),
    points.map(([f]) => Math.log(f)),
    points.map(([, db]) => db),
  )
}
