import type { TFunction } from 'i18next'

import type { MixParamValue } from '~/features/mixing/types'
import { choiceLabel } from '~/features/mixing/utils/choiceLabel'
import { mixValueText } from '~/features/mixing/utils/mixValueText'

/** A setting's value in words: "-2.0 dB", "Muted", "12 dB/oct". */
export const settingValue = (
  param: string,
  value: MixParamValue | null,
  t: TFunction,
): string =>
  typeof value === 'string'
    ? choiceLabel(param, value, t)
    : mixValueText(param, value, t)
