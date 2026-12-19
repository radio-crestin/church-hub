import type { RingOutNotch } from './types'
import type { EqBand } from '../../utils/eqResponse'

/** A ring-out's notches as the EQ curve draws them: narrow bells. */
export function notchBands(notches: RingOutNotch[]): EqBand[] {
  return notches.map((n) => ({ type: 'PEQ', f: n.hz, g: n.gainDb, q: n.q }))
}
