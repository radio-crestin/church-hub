import { eqBandOp } from './eqBandOp'
import type { EqBand } from './eqBands'
import type { Rendered, RenderOp } from './types'

/** Bands as ops, each with its gain times `sign`; a cut that would have to be taken out is said instead. */
export function eqBandsRendered(bands: EqBand[], sign: 1 | -1): Rendered {
  const ops: RenderOp[] = []
  const notSimulated: string[] = []
  for (const band of bands) {
    const op = eqBandOp(band, sign)
    if (op === undefined) {
      notSimulated.push(
        `EQ band ${band.band} (${band.type}): the capture is already past this cut, so it can not be taken out.`,
      )
    } else if (op) {
      ops.push(op)
    }
  }
  return { ops, notSimulated }
}
