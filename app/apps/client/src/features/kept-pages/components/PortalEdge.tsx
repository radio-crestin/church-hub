import { useLayoutEffect } from 'react'

import { useKeptPage } from '../hooks/useKeptPage'
import { putPortal, takePortalAway } from '../service/placePortal'
import { withoutOpenDialogs } from '../service/withoutOpenDialogs'
import type { PagePortalPlace } from '../types'

interface PortalEdgeProps extends Pick<PagePortalPlace, 'container' | 'onPut'> {
  /** What the portal renders in. */
  box: HTMLElement
}

/**
 * Puts a portal's box in its container, and takes it away with its page. It
 * goes first in the box: React focuses (`autoFocus`) and runs layout effects
 * in order, and what comes after it must already be in the document, or a
 * field takes no focus and a menu measures itself as empty.
 */
export function PortalEdge({ box, container, onPut }: PortalEdgeProps) {
  const page = useKeptPage()

  useLayoutEffect(() => {
    // Already there when its page is back (showPage).
    const place = page?.portals.get(box) ?? { container, onPut, isOpen: true }
    place.isOpen = true
    putPortal(box, place)
    page?.portals.set(box, place)
    return () => {
      withoutOpenDialogs(box, () => takePortalAway(box, place))
      // A hidden page keeps its place: showPage puts it back.
      if (page?.portals.has(box) && !page.isShown) place.isOpen = false
      else page?.portals.delete(box)
    }
  }, [box, container, onPut, page])

  return null
}
