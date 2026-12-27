import type { TFunction } from 'i18next'

import { paramLabel } from '~/features/mixing/utils/paramLabel'
import { isEffectSetting } from './isEffectSetting'

/**
 * Which setting it is: "Gate threshold"; null when its channel's or effect's
 * name says enough: a mute, a volume, or a setting of an effect, which only
 * the effect in the slot can name.
 */
export const settingName = (param: string, t: TFunction): string | null =>
  param === 'on' || param === 'level' || isEffectSetting(param)
    ? null
    : paramLabel(param, t)
