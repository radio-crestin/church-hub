import { useCallback, useEffect } from 'react'

import {
  KEYBOARD_PRIORITY,
  listenForPageKeyClaims,
  useKeyboardNavigationHandler,
} from '~/features/keyboard-shortcuts'
import { isTypingTarget } from '~/utils/isTypingTarget'

interface UseSongSlideSelectionKeyboardOptions {
  slidesCount: number
  selectedSlideIndex: number
  onSelectSlide: (index: number) => void
  onPresentSlide: () => void
  onGoBack: () => void
  enabled?: boolean
}

/**
 * Keyboard navigation for song slide selection (when not presenting)
 * Registered at PAGE priority (higher than global presentation shortcuts)
 */
export function useSongSlideSelectionKeyboard({
  slidesCount,
  selectedSlideIndex,
  onSelectSlide,
  onPresentSlide,
  onGoBack,
  enabled = true,
}: UseSongSlideSelectionKeyboardOptions) {
  const handleKeyDown = useCallback(
    (event: KeyboardEvent): boolean => {
      switch (event.key) {
        case 'ArrowDown':
        case 'ArrowRight':
          event.preventDefault()
          if (selectedSlideIndex < slidesCount - 1) {
            onSelectSlide(selectedSlideIndex + 1)
          }
          return true

        case 'ArrowUp':
        case 'ArrowLeft':
          event.preventDefault()
          if (selectedSlideIndex > 0) {
            onSelectSlide(selectedSlideIndex - 1)
          }
          return true

        case 'Enter':
        // F5 is what a presenter remote's "present/start" button sends — start
        // presenting the currently-focused slide (first verse, last, whatever
        // is selected), same as Enter.
        case 'F5':
          event.preventDefault()
          onPresentSlide()
          return true

        // Esc in a field belongs to the field: it never leaves the page.
        case 'Escape':
          if (isTypingTarget(event.target as Element | null)) return false
          event.preventDefault()
          onGoBack()
          return true

        default:
          return false
      }
    },
    [slidesCount, selectedSlideIndex, onSelectSlide, onPresentSlide, onGoBack],
  )

  // F5 is also the Songs sidebar key; on an open song it still presents.
  const isActive = enabled && slidesCount > 0
  useEffect(() => {
    if (!isActive) return
    return listenForPageKeyClaims((shortcut) => {
      if (shortcut !== 'F5') return false
      onPresentSlide()
      return true
    })
  }, [isActive, onPresentSlide])

  // Register with PAGE priority (higher than global presentation shortcuts)
  useKeyboardNavigationHandler(
    'song-slide-selection',
    KEYBOARD_PRIORITY.PAGE,
    handleKeyDown,
    isActive,
  )
}
