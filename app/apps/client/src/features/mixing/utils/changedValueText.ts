import type { TFunction } from 'i18next'

import { consoleValueText } from './consoleValueText'
import { formatParamNumber } from './formatParamNumber'
import { mixValueText } from './mixValueText'
import type { MixParamValue, MixState, NamedSetting } from '../types'

/** A value a parameter was changed from or to, in words: "-12.0 dB", "No-Stressor", "Bus 1 · Wedge 1"; a model's own setting in its unit. */
export function changedValueText(
  { param, setting }: { param: string; setting?: NamedSetting },
  value: MixParamValue | null,
  mix: MixState | undefined,
  t: TFunction,
): string {
  if (setting && typeof value === 'number') {
    return formatParamNumber(value, setting.unit)
  }
  return consoleValueText(param, value, mix, t) ?? mixValueText(param, value, t)
}
