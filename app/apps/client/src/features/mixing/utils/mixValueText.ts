import type { TFunction } from 'i18next'

import { formatDb } from './formatDb'
import type { MixValue } from '../types'

/** A logged value as the operator reads it: "-12.0 dB", "On", "Muted", or "?" when it wasn't known. */
export function mixValueText(
  param: MixValue['param'],
  value: boolean | number | null,
  t: TFunction,
): string {
  if (value === null) return t('mixing:changes.unknown')
  if (param === 'on')
    return t(value ? 'mixing:changes.on' : 'mixing:changes.muted')
  return `${formatDb(Number(value))} dB`
}
