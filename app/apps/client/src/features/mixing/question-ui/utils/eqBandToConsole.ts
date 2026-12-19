import type { EqBand } from '../../utils/eqResponse'
import type { EqBandUi } from '../types'

/** The console's names for the band types eqResponse draws. */
const CONSOLE_TYPES: Record<EqBandUi['type'], string> = {
  peq: 'PEQ',
  lowshelf: 'LShv',
  highshelf: 'HShv',
  highpass: 'LCut',
  lowpass: 'HCut',
}

/** An agent's band as the mixer's EQ curve draws it. */
export function eqBandToConsole(band: EqBandUi): EqBand {
  return { ...band, type: CONSOLE_TYPES[band.type] }
}
