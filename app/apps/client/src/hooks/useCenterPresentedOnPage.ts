import { useEffectOnChange } from '~/hooks/useEffectOnChange'
import { getVisibleScrollArea } from '~/ui/scroll/getVisibleScrollArea'
import { smoothScrollTo } from '~/ui/scroll/smoothScrollTo'

/** Moving the page oneself; a plain tap is not a scroll. */
const SCROLL_GESTURES = ['wheel', 'touchmove'] as const

/** How far the page must move to put `row` in the middle of what one sees. */
function distanceToMiddle(page: HTMLElement, row: HTMLElement): number {
  const area = getVisibleScrollArea(page)
  const { top, height } = row.getBoundingClientRect()
  const toMiddle = top + height / 2 - (area.top + area.height / 2)
  // A row taller than the screen shows from its first line.
  return Math.min(toMiddle, top - area.top)
}

/**
 * Keeps the row that is on the projector in the middle of the page, for a list
 * that grows with its rows while the page scrolls (a phone's). A list that
 * scrolls in its own box has `useFollowPresentedScroll`.
 *
 * It aligns more than once, as that hook does: going into another program item
 * opens it and closes the one before, after the position has changed. Scrolling
 * by hand ends it until the next change.
 *
 * @param listRef The list, inside the page's scrolling area.
 * @param rowRef The live row.
 * @param position The live position: each change brings its row to the middle.
 * @param enabled Whether the page is what scrolls.
 */
export function useCenterPresentedOnPage(
  listRef: React.RefObject<HTMLElement | null>,
  rowRef: React.RefObject<HTMLElement | null>,
  position: number,
  enabled: boolean,
): void {
  useEffectOnChange(() => {
    const page = listRef.current?.closest<HTMLElement>('[data-page-scroll]')
    if (!enabled || position < 0 || !page) return

    const center = () => {
      if (!rowRef.current) return
      smoothScrollTo(page, () => {
        const row = rowRef.current
        return page.scrollTop + (row ? distanceToMiddle(page, row) : 0)
      })
    }
    const timers = [0, 100, 320, 600].map((delay) => setTimeout(center, delay))
    const stop = () => {
      for (const timer of timers) clearTimeout(timer)
    }
    for (const gesture of SCROLL_GESTURES) {
      page.addEventListener(gesture, stop, { passive: true })
    }

    return () => {
      stop()
      for (const gesture of SCROLL_GESTURES) {
        page.removeEventListener(gesture, stop)
      }
    }
  }, [listRef, rowRef, position, enabled])
}
