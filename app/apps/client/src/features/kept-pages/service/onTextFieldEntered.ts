/**
 * Calls `run` as the user enters a text field, before anything is typed in it.
 * The cursor stays there, wherever what runs takes it (a form that starts in
 * its first field). Returns what stops listening.
 */
export function onTextFieldEntered(run: () => void): () => void {
  const entered = ({ target }: FocusEvent) => {
    if (!(target instanceof HTMLElement)) return
    if (!target.matches('input, textarea') && !target.isContentEditable) return
    run()
    target.focus({ preventScroll: true })
  }
  window.addEventListener('focusin', entered, true)
  return () => window.removeEventListener('focusin', entered, true)
}
