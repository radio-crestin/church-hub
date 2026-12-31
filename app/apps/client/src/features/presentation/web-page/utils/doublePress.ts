import type { KeyboardEvent } from 'react'

/**
 * A press this soon after one that changed what is under it comes from the same
 * hurried hand: it is not for what stands there now.
 */
export const DOUBLE_PRESS_MS = 500

/** A key held down is one press, however long. */
export function pressOnce(event: KeyboardEvent) {
  if (event.repeat) event.preventDefault()
}
