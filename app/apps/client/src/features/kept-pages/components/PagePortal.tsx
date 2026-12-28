import { type ReactNode, useState } from 'react'
import { createPortal } from 'react-dom'

import { PortalEdge } from './PortalEdge'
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
  const [box] = useState(createContentsBox)

  return createPortal(
    <>
      <PortalEdge box={box} container={container} onPut={onPut} />
      {children}
    </>,
    box,
  )
}
