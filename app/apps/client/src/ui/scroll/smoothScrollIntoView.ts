import { getScrollContainer } from './getScrollContainer'
import { smoothScrollTo } from './smoothScrollTo'
import { visibleScrollBox } from './visibleScrollBox'

type Alignment = 'start' | 'center' | 'end'

/** Like `scrollIntoView`'s `block`: `nearest` moves only when it's cut off. */
export type ScrollBlock = Alignment | 'nearest'

/** How far the scroller must move to put `element` at `alignment`. */
function distanceToAlign(
  scroller: HTMLElement,
  element: HTMLElement,
  alignment: Alignment,
) {
  const box = visibleScrollBox(scroller)
  const rect = element.getBoundingClientRect()
  if (alignment === 'start') return rect.top - box.top
  if (alignment === 'end') return rect.bottom - box.bottom
  return (rect.top + rect.bottom) / 2 - (box.top + box.bottom) / 2
}

/** `nearest` resolved once, so the target holds still while the list moves. */
function resolveAlignment(
  scroller: HTMLElement,
  element: HTMLElement,
  block: ScrollBlock,
): Alignment | null {
  if (block !== 'nearest') return block
  if (distanceToAlign(scroller, element, 'start') < 0) return 'start'
  if (distanceToAlign(scroller, element, 'end') > 0) return 'end'
  return null
}

/**
 * `element.scrollIntoView` through the app's one scroll animation
 * (`smoothScrollTo`): interruptible, measured every frame, instant under
 * reduced motion.
 */
export function smoothScrollIntoView(
  element: HTMLElement,
  block: ScrollBlock = 'center',
) {
  const scroller = getScrollContainer(element.parentElement ?? element)
  const alignment = resolveAlignment(scroller, element, block)
  if (!alignment) return
  smoothScrollTo(
    scroller,
    () => scroller.scrollTop + distanceToAlign(scroller, element, alignment),
  )
}
