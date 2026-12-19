import type { TFunction } from 'i18next'

import type { EquipmentMic } from '../types'

/** A mic's line under its name: its type (or measurement), its pattern, and when no curve is known. */
export function micMeta(mic: EquipmentMic, t: TFunction): string {
  return [
    mic.purpose === 'measurement'
      ? t('mixing:equipment.purposes.measurement')
      : mic.micType && t(`mixing:stage.micTypes.${mic.micType}`),
    mic.patterns[0] && t(`mixing:equipment.patterns.${mic.patterns[0]}`),
    !mic.hasResponseCurve && t('mixing:equipment.noCurve'),
  ]
    .filter(Boolean)
    .join(' · ')
}
