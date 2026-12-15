import type { TFunction } from 'i18next'

import { formatDb } from './formatDb'
import type { MixParam, MixParamValue, SettingType } from '../types'

const ON_OFF: Record<string, string> = {
  ON: 'mixing:settings.on',
  OFF: 'mixing:settings.off',
}

function numberText(value: number, type: SettingType | undefined) {
  if (type?.kind === 'level') return formatDb(value)
  const digits = Math.abs(value) >= 100 || type?.kind === 'int' ? 0 : 1
  return Number(value.toFixed(digits)).toString()
}

/** A value as the operator reads it: "-12.0 dB", "Muted", "On", "1.2 kHz"; "?" when it wasn't known. */
export function settingValueText(
  { param }: MixParam,
  value: MixParamValue | null | undefined,
  t: TFunction,
  type?: SettingType,
  unit?: string,
): string {
  if (value === null || value === undefined) return t('mixing:changes.unknown')
  if (typeof value === 'boolean') {
    return t(value ? 'mixing:changes.on' : 'mixing:changes.muted')
  }
  if (typeof value === 'string') {
    return ON_OFF[value] ? t(ON_OFF[value]) : value
  }
  if (param === 'level') return `${formatDb(value)} dB`
  if (unit === 'Hz' && value >= 1000) {
    return `${Number((value / 1000).toFixed(2))} kHz`
  }
  const text = numberText(value, type)
  return unit ? `${text} ${unit}` : text
}
