import type { ResponseCurve } from './types'

/** A curve's level at a frequency, read between its points on a log scale. */
export function curveAt(curve: ResponseCurve, freqHz: number): number {
  const { freqHz: f, db } = curve
  if (freqHz <= f[0]) return db[0]
  for (let i = 1; i < f.length; i++) {
    if (freqHz <= f[i]) {
      const t = Math.log(freqHz / f[i - 1]) / Math.log(f[i] / f[i - 1])
      return db[i - 1] + t * (db[i] - db[i - 1])
    }
  }
  return db[db.length - 1]
}
