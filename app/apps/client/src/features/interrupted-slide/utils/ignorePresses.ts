/** Longer than the two presses of a double click or a double tap are apart. */
const IGNORED_MS = 500

let ignoredUntil = 0

function ignore(event: Event) {
  if (performance.now() >= ignoredUntil) return
  event.preventDefault()
  event.stopPropagation()
}

/**
 * For half a second no press does anything, anywhere in the window: once the
 * offer is answered something else takes its place under the finger, and the
 * second press of a hasty double tap would land on it ("previous", on a phone).
 */
export function ignorePresses() {
  ignoredUntil = performance.now() + IGNORED_MS
  window.addEventListener('click', ignore, true)
  window.addEventListener('dblclick', ignore, true)
}
