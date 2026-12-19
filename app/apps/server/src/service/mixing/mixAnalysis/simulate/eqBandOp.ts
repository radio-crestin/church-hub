import type { EqBand } from './eqBands'
import type { RenderOp } from './types'

/** Gains this small change nothing audible: no op. */
const FLAT_DB = 0.05

/**
 * A band as an op, its gain times `sign` (-1: the band's exact inverse, a bell or shelf of the opposite gain), or
 * null when it does nothing; a cut has no inverse (`undefined`).
 */
export function eqBandOp(
  band: EqBand,
  sign: 1 | -1 = 1,
): RenderOp | null | undefined {
  const { hz, q } = band
  const db = band.db * sign
  switch (band.type) {
    case 'LCut':
      return sign === 1 ? { kind: 'highpass', hz } : undefined
    case 'HCut':
      return sign === 1 ? { kind: 'lowpass', hz } : undefined
    case 'LShv':
      return Math.abs(db) < FLAT_DB ? null : { kind: 'lowshelf', hz, db, q }
    case 'HShv':
      return Math.abs(db) < FLAT_DB ? null : { kind: 'highshelf', hz, db, q }
    default:
      return Math.abs(db) < FLAT_DB ? null : { kind: 'bell', hz, db, q }
  }
}
