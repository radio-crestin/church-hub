import type { TFunction } from 'i18next'

import { formatDb } from './formatDb'
import { formatParamNumber } from './formatParamNumber'
import { paramUnit } from './paramUnit'
import type { MixParamValue } from '../types'

/** A logged value as the operator reads it: "-12.0 dB", "On", "Muted", "120 Hz", "HP12", or "?" when it wasn't known. */
export function mixValueText(
  param: string,
  value: MixParamValue | null,
  t: TFunction,
): string {
  if (value === null) return t('mixing:changes.unknown')
  if (typeof value === 'boolean') {
    if (param === 'on') {
      return t(value ? 'mixing:changes.on' : 'mixing:changes.muted')
    }
    return t(value ? 'mixing:changes.on' : 'mixing:changes.off')
  }
  if (typeof value === 'string') return value
  if (param === 'level') return `${formatDb(value)} dB`
  return formatParamNumber(value, paramUnit(param))
}
