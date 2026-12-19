import type { QuestionUiInput } from './schemas/questionUiSchema'

/** The types whose value is the person's answer (the others only show). */
const ANSWERING = new Set(['choice-cards', 'number', 'checklist', 'custom'])

/** The ui gives an answer of its own (a stage only when the person picks a spot on it). */
export function uiAnswers(ui: QuestionUiInput | undefined): boolean {
  if (!ui) return false
  if (ui.type === 'stage-position') return ui.pick
  return ANSWERING.has(ui.type)
}
