import { useEffect } from 'react'

/**
 * Focuses a page's search from its keyboard shortcut without a new address, so
 * the page stays as it is: the one open, or one that is just coming back as it
 * was left (features/kept-pages), which hears of it once it runs again.
 */

const FOCUS_SEARCH_EVENT = 'focus-search-input'

/** The page whose search was asked for and isn't focused yet. */
let askedFor: string | null = null

const withoutSlash = (route: string) => route.replace(/\/$/, '')

export function emitFocusSearchEvent(route: string) {
  askedFor = withoutSlash(route)
  window.dispatchEvent(new Event(FOCUS_SEARCH_EVENT))
}

export function useFocusSearchEvent(
  route: string,
  onFocus: () => void,
  enabled = true,
) {
  useEffect(() => {
    if (!enabled) return

    const handleFocusEvent = () => {
      if (askedFor !== withoutSlash(route)) return
      askedFor = null
      onFocus()
    }

    handleFocusEvent()
    window.addEventListener(FOCUS_SEARCH_EVENT, handleFocusEvent)
    return () => {
      window.removeEventListener(FOCUS_SEARCH_EVENT, handleFocusEvent)
    }
  }, [route, onFocus, enabled])
}
