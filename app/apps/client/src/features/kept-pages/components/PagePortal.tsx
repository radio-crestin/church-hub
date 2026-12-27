import { type ReactNode, useContext, useLayoutEffect, useState } from 'react'
import { createPortal } from 'react-dom'

import { KeptPageContext } from '../context/KeptPageContext'
import { withoutOpenDialogs } from '../service/withoutOpenDialogs'
import { createContentsBox } from '../utils/createContentsBox'

interface PagePortalProps {
  children: ReactNode
  container: Element | DocumentFragment
}

/**
 * What createPagePortal renders: a portal in a box of its own, which leaves
 * the container while its page is hidden and is back with it.
 */
export function PagePortal({ children, container }: PagePortalProps) {
  const page = useContext(KeptPageContext)
  const [box] = useState(createContentsBox)

  useLayoutEffect(() => {
    // Already there when its page is back (showPage): moving it would scroll
    // it to its start again.
    if (box.parentNode !== container) container.append(box)
    page?.portals.set(box, { container, isOpen: true })
    return () => {
      withoutOpenDialogs(box, () => box.remove())
      // A hidden page keeps its place: showPage puts it back.
      const place = page?.portals.get(box)
      if (place && !page?.isShown) place.isOpen = false
      else page?.portals.delete(box)
    }
  }, [box, container, page])

  return createPortal(children, box)
}
