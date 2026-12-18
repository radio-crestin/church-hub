import { xOf, yOf } from './chartScale'
import { MAX_DB } from './constants'
import type { ResponseCurve } from './types'

/** An SVG path through a curve's points, clipped to the chart's level range. */
export function curvePath(curve: ResponseCurve): string {
  return curve.freqHz
    .map((f, i) => {
      const db = Math.min(MAX_DB, Math.max(-MAX_DB, curve.db[i]))
      return `${i === 0 ? 'M' : 'L'}${xOf(f).toFixed(1)},${yOf(db).toFixed(1)}`
    })
    .join('')
}
