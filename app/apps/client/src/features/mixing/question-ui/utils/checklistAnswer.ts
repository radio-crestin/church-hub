import type { TFunction } from 'i18next'

import type { ChecklistUi } from '../types'

/** A checklist as its answer: which steps are done and which are not. */
export function checklistAnswer(
  ui: ChecklistUi,
  checked: boolean[],
  t: TFunction<'questionUi'>,
): string {
  const done = ui.items.filter((_, i) => checked[i]).map((item) => item.label)
  const open = ui.items.filter((_, i) => !checked[i]).map((item) => item.label)
  if (!open.length) return t('checklist.allDone', { done: done.join(', ') })
  if (!done.length) return t('checklist.noneDone', { open: open.join(', ') })
  return t('checklist.answer', {
    done: done.join(', '),
    open: open.join(', '),
  })
}
