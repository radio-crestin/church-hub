import type { TFunction } from 'i18next'

import { formatHz } from './formatHz'
import type { RoomMode } from './types'

/** "48 Hz peak, +4.6 dB · length mode 1". */
export function modeLabel(t: TFunction<'mixing'>, mode: RoomMode): string {
  const gain = `${mode.gainDb > 0 ? '+' : ''}${mode.gainDb.toFixed(1)}`
  const found = t(`rooms.acoustics.mode.${mode.type}`, {
    freq: formatHz(mode.freqHz),
    gain,
  })
  return mode.label ? `${found} · ${mode.label}` : found
}
