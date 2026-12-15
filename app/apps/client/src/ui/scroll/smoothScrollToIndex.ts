import type { Virtualizer } from '@tanstack/react-virtual'

import { smoothScrollTo } from './smoothScrollTo'

type Alignment = 'start' | 'center' | 'end' | 'auto'

/**
 * `virtualizer.scrollToIndex` through the app's one scroll animation
 * (`smoothScrollTo`). The row's offset is asked of the virtualizer every
 * frame, so rows measured on the way still land the target exactly. `auto` is
 * resolved once: a row already in view doesn't move the list.
 */
export function smoothScrollToIndex(
  virtualizer: Virtualizer<HTMLElement, Element>,
  index: number,
  align: Alignment = 'auto',
) {
  const scroller = virtualizer.scrollElement
  const offset = virtualizer.getOffsetForIndex(index, align)
  if (!scroller || !offset) return
  const [, resolved] = offset
  if (resolved === 'auto') return
  smoothScrollTo(
    scroller,
    () =>
      virtualizer.getOffsetForIndex(index, resolved)?.[0] ?? scroller.scrollTop,
  )
}
