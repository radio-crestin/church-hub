import { round1 } from './round1'

/** The 99th percentile of 100 ms peaks, dBFS (-120 when empty). */
export function percentile99(peaks: Float32Array): number {
  if (peaks.length === 0) return -120
  const sorted = Float32Array.from(peaks).sort()
  return round1(
    sorted[
      Math.min(sorted.length - 1, Math.floor(sorted.length * 0.99))
    ] as number,
  )
}
