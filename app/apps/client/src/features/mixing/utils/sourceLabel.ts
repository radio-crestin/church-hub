import type { TFunction } from 'i18next'

import type { MixChange } from '../types'

/** Who made a change: the person's name, the agent's ("Claude Code"), "On the mixer", "Automation", "Undo", "Assistant". */
export function sourceLabel(change: MixChange, t: TFunction): string {
  if (change.source === 'operator' && change.user?.name) return change.user.name
  if (change.source === 'ai' && change.agent) return change.agent
  return t(`mixing:changes.source.${change.source}`)
}
