import { responseAt } from './responseAt'
import { round } from './round'
import type { ResponsePoint } from './types'

/** The same curve with 0 dB at 1 kHz (or at the end nearest 1 kHz when it does not reach it). */
export function normalizeAt1k(points: ResponsePoint[]): ResponsePoint[] {
  const sorted = [...points].sort((a, b) => a[0] - b[0])
  const ref = responseAt(sorted, 1000)
  return sorted.map(([f, db]) => [f, round(db - ref, 2)])
}
