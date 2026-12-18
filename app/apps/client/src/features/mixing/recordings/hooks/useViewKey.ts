import { useCallback } from 'react'

import {
  KEYBOARD_PRIORITY,
  useKeyboardNavigationHandler,
} from '~/features/keyboard-shortcuts'
import { isTypingTarget } from '~/utils/isTypingTarget'

/** A control that takes Space itself (a button presses, a checkbox ticks). */
const takesSpace = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  target.closest('button, a, input, select, textarea, [role="menu"]') !== null

/**
 * One of the Recordings view's keys: Space plays or pauses the open
 * recording, `R` opens Record. Keys typed into a field, or pressed with a
 * modifier, are left alone; so is an undefined `action`.
 */
export function useViewKey(key: ' ' | 'r', action: (() => void) | undefined) {
  const onKeyDown = useCallback(
    (event: KeyboardEvent): boolean => {
      if (
        !action ||
        event.defaultPrevented ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        event.shiftKey ||
        event.key.toLowerCase() !== key ||
        isTypingTarget(event.target as Element) ||
        (key === ' ' && takesSpace(event.target))
      ) {
        return false
      }
      event.preventDefault()
      action()
      return true
    },
    [key, action],
  )
  useKeyboardNavigationHandler(
    `mixing-recordings-key-${key === ' ' ? 'space' : key}`,
    KEYBOARD_PRIORITY.PAGE,
    onKeyDown,
  )
}
