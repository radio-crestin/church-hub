import { useCallback } from 'react'

import {
  KEYBOARD_PRIORITY,
  useKeyboardNavigationHandler,
} from '~/features/keyboard-shortcuts'
import { shortcutFromKeyboardEvent } from '~/features/keyboard-shortcuts/utils/shortcutFromKeyboardEvent'

/** Opens the add window, on the pages that add to a presentation or a queue. */
export const ADD_ITEM_SHORTCUT = 'CommandOrControl+K'

export function useAddItemShortcut(onOpen: () => void, enabled: boolean) {
  const handleKeyDown = useCallback(
    (event: KeyboardEvent): boolean => {
      if (shortcutFromKeyboardEvent(event) !== ADD_ITEM_SHORTCUT) return false
      event.preventDefault()
      onOpen()
      return true
    },
    [onOpen],
  )
  useKeyboardNavigationHandler(
    'add-item',
    KEYBOARD_PRIORITY.PAGE,
    handleKeyDown,
    enabled,
  )
}
