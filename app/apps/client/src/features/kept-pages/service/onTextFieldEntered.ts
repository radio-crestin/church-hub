/** Calls `run` as the user enters a text field, before anything is typed in it. Returns what stops listening. */
export function onTextFieldEntered(run: () => void): () => void {
  const entered = ({ target }: FocusEvent) => {
    if (!(target instanceof HTMLElement)) return
    if (target.matches('input, textarea') || target.isContentEditable) run()
  }
  window.addEventListener('focusin', entered, true)
  return () => window.removeEventListener('focusin', entered, true)
}
