import type { TFunction } from 'i18next'

import { settingValueText } from './settingValueText'
import type { MixParamValue, MixValue } from '../types'

/** A logged value as the operator reads it: "-12.0 dB", "On", "Muted", "4.5", or "?" when it wasn't known. */
export function mixValueText(
  param: MixValue['param'],
  value: MixParamValue | null,
  t: TFunction,
): string {
  return settingValueText({ target: { kind: 'console' }, param }, value, t)
}
