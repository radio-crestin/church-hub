import { type ReactNode, useLayoutEffect, useState } from 'react'
import { createPortal } from 'react-dom'

import { useKeptPage } from '../hooks/useKeptPage'
import { putPortal, takePortalAway } from '../service/placePortal'
import { withoutOpenDialogs } from '../service/withoutOpenDialogs'
import type { PagePortalPlace } from '../types'
import { createContentsBox } from '../utils/createContentsBox'

interface PagePortalProps extends Pick<PagePortalPlace, 'container' | 'onPut'> {
  children: ReactNode
}

/**
 * What createPagePortal renders: a portal in a box of its own, which leaves
 * the container while its page is hidden and is back with it.
 */
export function PagePortal({ children, container, onPut }: PagePortalProps) {
  const page = useKeptPage()
  const [box] = useState(createContentsBox)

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

  return createPortal(children, box)
}
