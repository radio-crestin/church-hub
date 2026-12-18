import type { TFunction } from 'i18next'

import type { ProgramChange, ProgramChangeInput } from '../types'

/** A change in one sentence: "Add “X” after “Y”", "Remove “X”"… */
export function changeSummary(
  t: TFunction<'schedules'>,
  change: ProgramChange | ProgramChangeInput,
): string {
  const key = 'proposals.change'
  switch (change.kind) {
    case 'add':
      return change.afterTitle
        ? t(`${key}.add`, { title: change.title, after: change.afterTitle })
        : t(`${key}.addAtEnd`, { title: change.title })
    case 'remove':
      return t(`${key}.remove`, { title: change.title })
    case 'move':
      return change.afterTitle
        ? t(`${key}.move`, { title: change.title, after: change.afterTitle })
        : t(`${key}.moveToStart`, { title: change.title })
    case 'replace':
      return t(`${key}.replace`, {
        title: change.title,
        newTitle: change.newTitle,
      })
    case 'key':
      return t(`${key}.key`, { title: change.title, keyLine: change.keyLine })
  }
}
