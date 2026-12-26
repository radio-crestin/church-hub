import type { TFunction } from 'i18next'

import type { SelectOption } from '~/ui/select'
import { ANIMATION_TYPES } from './animationTypes'
import type { AnimationType } from '../../types'

/** The animations a list offers, named and grouped by what moves on its own. */
export function animationOptions(
  t: TFunction<'presentation'>,
  offered: (animation: (typeof ANIMATION_TYPES)[number]) => boolean,
): SelectOption<AnimationType>[] {
  return ANIMATION_TYPES.filter(offered).map(({ value, name, group }) => ({
    value,
    label: t(`screens.animation.types.${name}`),
    group: t(`screens.animation.groups.${group}`),
  }))
}
