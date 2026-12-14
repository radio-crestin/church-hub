/**
 * Whether Enter is pressing the button or link the keyboard moved focus to
 * (Tab): it presses that control, as it does anywhere, instead of a page's
 * Enter (show the selected slide or verse). A control focused by a click
 * isn't `:focus-visible`, so Enter after clicking a slide still shows it.
 */
export function isPressingFocusedControl(event: KeyboardEvent): boolean {
  return (
    event.key === 'Enter' &&
    event.target instanceof HTMLElement &&
    event.target.matches('button:focus-visible, a[href]:focus-visible')
  )
}
