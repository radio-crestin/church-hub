import type { KeyboardEvent } from 'react'

/**
 * For a dialog's `onKeyDownCapture`: the Enter that opened it may still be
 * held, and would go on to choose or save something nobody looked at.
 */
export function ignoreHeldEnter(event: KeyboardEvent) {
  if (event.key !== 'Enter' || !event.repeat) return
  event.preventDefault()
  event.stopPropagation()
}
