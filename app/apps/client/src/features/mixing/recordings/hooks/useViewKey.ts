import { useCallback, useEffect } from 'react'

import {
  KEYBOARD_PRIORITY,
  useKeyboardNavigationHandler,
} from '~/features/keyboard-shortcuts'
import { isTypingTarget } from '~/utils/isTypingTarget'

/** Controls whose own action Space is: a field, a link, a button, a menu. */
const SPACE_CONTROLS =
  'a[href], button, input, select, textarea, [role="button"], [role="checkbox"], [role="switch"], [role="menu"], [role="menuitem"], [aria-haspopup]'

/** The control last pressed with a pointer, while it keeps the focus: in the view it doesn't keep Space, as in Ableton. */
let pressed: Element | null = null

const rememberPressed = (event: PointerEvent) => {
  pressed =
    event.target instanceof Element
      ? event.target.closest(SPACE_CONTROLS)
      : null
}

/** Focus moved by the keyboard (Tab) to another control: that one keeps Space. */
const forgetPressed = (event: FocusEvent) => {
  if (event.target !== pressed) pressed = null
}

/**
 * A control that keeps Space for itself: one reached with the keyboard (Tab),
 * and any outside the Recordings view. A button in the view clicked with the
 * pointer (a row, M or S) leaves Space to play, as in Ableton; a slider has no
 * Space of its own, so Space plays from the ruler too.
 */
function takesSpace(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false
  const control = target.closest(SPACE_CONTROLS)
  if (!control) return false
  const inView = control.closest('[data-testid="mixing-recordings"]') !== null
  return !(inView && control === pressed && control.matches('button'))
}

/**
 * One of the Recordings view's keys: Space plays or pauses the open
 * recording, `R` opens Record. Keys typed into a field, or pressed with a
 * modifier, are left alone; so is an undefined `action`.
 */
export function useViewKey(key: ' ' | 'r', action: (() => void) | undefined) {
  useEffect(() => {
    if (key !== ' ') return
    document.addEventListener('pointerdown', rememberPressed, true)
    document.addEventListener('focusin', forgetPressed)
    return () => {
      document.removeEventListener('pointerdown', rememberPressed, true)
      document.removeEventListener('focusin', forgetPressed)
    }
  }, [key])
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
        isTypingTarget(event.target as Element)
      ) {
        return false
      }
      // Handled by leaving it to the focused control: the browser presses it, and the app's slide keys don't take it.
      if (key === ' ' && takesSpace(event.target)) return true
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
