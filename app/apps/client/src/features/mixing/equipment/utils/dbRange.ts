import type { ResponsePoint } from '../types'

/** The chart's ± range: the curve's largest level rounded up to 5 dB, at least ±10 dB. */
export function dbRange(points: ResponsePoint[]): number {
  const largest = Math.max(10, ...points.map(([, db]) => Math.abs(db)))
  return Math.ceil(largest / 5) * 5
}
