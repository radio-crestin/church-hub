/** Inputs a phone answers with a picker or a tap, not with its keyboard. */
const NO_KEYBOARD_INPUTS = new Set([
  'button',
  'checkbox',
  'color',
  'date',
  'datetime-local',
  'file',
  'hidden',
  'image',
  'month',
  'radio',
  'range',
  'reset',
  'submit',
  'time',
  'week',
])

/** Whether a phone shows its on-screen keyboard for this element once focused. */
export function raisesKeyboard(element: Element | null): boolean {
  if (!(element instanceof HTMLElement) || element.inputMode === 'none') {
    return false
  }
  if (element instanceof HTMLInputElement) {
    return !element.readOnly && !NO_KEYBOARD_INPUTS.has(element.type)
  }
  if (element instanceof HTMLTextAreaElement) return !element.readOnly
  return element.isContentEditable
}
