import type { TFunction } from 'i18next'

import type { MixValue } from '~/features/mixing/types'
import { namedParamLabel } from '~/features/mixing/utils/namedParamLabel'
import { isEffectSetting } from './isEffectSetting'

/**
 * Which setting it is: "Gate threshold", "Compressor: Gain"; null when its
 * channel's or effect's name says enough: a mute, a volume, or a setting of
 * an effect, which only the effect in the slot can name.
 */
export const settingName = (
  {
    param,
    setting,
    value,
  }: Pick<MixValue, 'param' | 'setting'> & Partial<Pick<MixValue, 'value'>>,
  t: TFunction,
): string | null =>
  param === 'on' || param === 'level' || isEffectSetting(param)
    ? null
    : namedParamLabel({ param, setting, values: [value] }, t)
