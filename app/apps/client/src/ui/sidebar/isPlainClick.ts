import type { MouseEvent } from 'react'

/** Cmd/Ctrl/Shift-click keeps the browser's own meaning (a new tab or window). */
export function isPlainClick(event?: MouseEvent): boolean {
  if (!event) return true
  const { metaKey, ctrlKey, shiftKey, altKey } = event
  return !(metaKey || ctrlKey || shiftKey || altKey)
}
