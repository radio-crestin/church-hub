import { CHART_FREQS } from './constants'
import { correctionCurve } from './correctionCurve'
import { curveAt } from './curveAt'
import type { PeqBand, ResponseCurve } from './types'

/** The measured response with the EQ bands applied: what the room should sound like after. */
export function afterCurve(
  measured: ResponseCurve,
  bands: PeqBand[],
): ResponseCurve {
  const eq = correctionCurve(bands)
  return {
    freqHz: CHART_FREQS,
    db: CHART_FREQS.map((f, i) => curveAt(measured, f) + eq.db[i]),
  }
}
