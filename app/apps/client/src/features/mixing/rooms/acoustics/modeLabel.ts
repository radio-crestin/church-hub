import type { TFunction } from 'i18next'

import { formatHz } from './formatHz'
import type { RoomMode } from './types'

/** "48 Hz peak, +4.6 dB · length mode 1" ("+4,6 dB" in Romanian). */
export function modeLabel(
  t: TFunction<'mixing'>,
  mode: RoomMode,
  language: string,
): string {
  const gain = new Intl.NumberFormat(language, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
    signDisplay: 'exceptZero',
  }).format(mode.gainDb)
  const found = t(`rooms.acoustics.mode.${mode.type}`, {
    freq: formatHz(mode.freqHz, language),
    gain,
  })
  return mode.label ? `${found} · ${mode.label}` : found
}
