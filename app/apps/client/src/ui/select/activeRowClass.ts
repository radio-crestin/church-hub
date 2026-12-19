/**
 * The fill of the row under the pointer, plus the focus ring when the
 * keyboard moved there: a grey fill alone is too faint to follow by
 * keyboard in a dim room.
 */
export function activeRowClass(isActive: boolean, byKeyboard: boolean) {
  if (!isActive) return ''
  return byKeyboard ? 'bg-hover ring-1 ring-inset ring-focus' : 'bg-hover'
}
