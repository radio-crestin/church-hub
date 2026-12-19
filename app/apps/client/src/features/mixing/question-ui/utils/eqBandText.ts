import type { TFunction } from 'i18next'

import { formatFrequency } from './formatFrequency'
import { formatQuantity } from './formatQuantity'
import type { EqBandUi } from '../types'

/** A band as a sound tech reads it: "HPF 100 Hz", "300 Hz −3 dB Q 1.4", "High shelf 8 kHz +2 dB". */
export function eqBandText(
  band: EqBandUi,
  t: TFunction,
  language: string,
): string {
  return t(`eq.bands.${band.type}`, {
    f: formatFrequency(band.f, language),
    g: formatQuantity(band.g, 'dB', language, { signed: true }),
    q: formatQuantity(band.q, '', language, { digits: 2 }),
  })
}
