import type { TFunction } from 'i18next'

import { checklistAnswer } from './checklistAnswer'
import { numberAnswer } from './numberAnswer'
import type { ShownUi, UiAnswer } from '../types'

/** The answer a component gives before the person touches it: a number's starting value, a checklist as ticked. */
export function initialUiAnswer(
  ui: ShownUi | undefined,
  t: TFunction<'questionUi'>,
): UiAnswer {
  if (ui?.type === 'number' && ui.value !== undefined) {
    return numberAnswer(ui, ui.value)
  }
  if (ui?.type === 'checklist') {
    return checklistAnswer(
      ui,
      ui.items.map((item) => item.checked),
      t,
    )
  }
  return null
}
