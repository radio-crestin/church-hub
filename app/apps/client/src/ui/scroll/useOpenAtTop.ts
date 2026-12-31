import { type RefObject, useLayoutEffect, useRef } from 'react'

import { getScrollContainer } from './getScrollContainer'

/**
 * Opens a list at its first row. On a phone the page itself scrolls and its
 * tabs share that: opened from the middle of another tab, the list would start
 * weeks back. Once, not again when the kept page comes back to the screen.
 */
export function useOpenAtTop(ref: RefObject<HTMLElement | null>): void {
  const isOpened = useRef(false)
  useLayoutEffect(() => {
    if (isOpened.current || !ref.current) return
    isOpened.current = true
    getScrollContainer(ref.current).scrollTop = 0
  }, [ref])
}
