import { bandResponseDb } from './bandResponseDb'
import { CHART_FREQS } from './constants'
import type { PeqBand, ResponseCurve } from './types'

/** What the EQ bands do together, across the chart's frequencies. */
export function correctionCurve(bands: PeqBand[]): ResponseCurve {
  return {
    freqHz: CHART_FREQS,
    db: CHART_FREQS.map((f) =>
      bands.reduce((sum, band) => sum + bandResponseDb(band, f), 0),
    ),
  }
}
