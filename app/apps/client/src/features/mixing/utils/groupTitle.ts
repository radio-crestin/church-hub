import type { TFunction } from 'i18next'

import type { ChangeGroup } from './groupChanges'
import { reasonText } from './reasonText'
import { sourceLabel } from './sourceLabel'
import { targetLabel } from './targetLabel'
import type { MixState } from '../types'

/** Several changes made together, on one line: "Claude · 6 changes on Vocal 1", "Scene: Sermon · 4 changes". */
export function groupTitle(
  group: ChangeGroup,
  mix: MixState | undefined,
  t: TFunction,
  language: string,
): string {
  const [first] = group.changes
  if (!first) return ''
  const names = new Set(
    group.changes.map((change) => targetLabel(change.change.target, mix, t)),
  )
  const [name] = names
  const count = group.changes.length
  // An agent is named; anything else says what it was for.
  const lead =
    (first.source !== 'ai' && reasonText(first.reason, t, language)) ||
    sourceLabel(first, t)
  const what =
    names.size === 1
      ? t('mixing:changes.countOn', { count, name })
      : t('mixing:changes.count', { count })
  return `${lead} · ${what}`
}
