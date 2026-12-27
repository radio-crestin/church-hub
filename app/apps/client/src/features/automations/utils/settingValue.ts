import type { TFunction } from 'i18next'

import type { MixParamValue } from '~/features/mixing/types'
import { choiceLabel } from '~/features/mixing/utils/choiceLabel'
import { mixValueText } from '~/features/mixing/utils/mixValueText'
import { volumeText } from './volumeText'

/** A setting's value in words: "−2 dB", "Muted", "12 dB/oct". */
export const settingValue = (
  param: string,
  value: MixParamValue | null,
  t: TFunction,
): string => {
  if (typeof value === 'string') return choiceLabel(param, value, t)
  if (param === 'level' && typeof value === 'number') return volumeText(value)
  if (param === 'on' && typeof value === 'boolean') {
    return t(value ? 'automations:value.on' : 'automations:value.muted')
  }
  return mixValueText(param, value, t)
}
