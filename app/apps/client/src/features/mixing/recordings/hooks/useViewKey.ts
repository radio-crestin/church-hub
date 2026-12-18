import { useCallback } from 'react'

import {
  KEYBOARD_PRIORITY,
  useKeyboardNavigationHandler,
} from '~/features/keyboard-shortcuts'
import { isTypingTarget } from '~/utils/isTypingTarget'

/**
 * A control that keeps Space for itself: a field, a checkbox, a link, a
 * menu, and any button outside the Recordings view. In the view, Space
 * plays even after a row, M or S was clicked, as in Ableton.
 */
const takesSpace = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.closest(
    'a, input, select, textarea, [role="menu"], [aria-haspopup]',
  ) !== null ||
    (target.closest('button') !== null &&
      target.closest('[data-testid="mixing-recordings"]') === null))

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
