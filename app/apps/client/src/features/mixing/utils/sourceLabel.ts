import type { TFunction } from 'i18next'

import type { MixChange } from '../types'

/** Who made a change: the person's name, "On the mixer", "Automation", "Undo", "Assistant". */
export function sourceLabel(change: MixChange, t: TFunction): string {
  if (change.source === 'operator' && change.user?.name) return change.user.name
  return t(`mixing:changes.source.${change.source}`)
}
