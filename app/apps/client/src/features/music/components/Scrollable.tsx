import { OverlayScrollbarsComponent } from 'overlayscrollbars-react'
import { type ReactNode, useState } from 'react'

import { ScrollViewportContext } from '~/ui/scroll/ScrollViewportContext'
import 'overlayscrollbars/overlayscrollbars.css'

const OPTIONS = {
  scrollbars: { autoHide: 'scroll', autoHideDelay: 400 },
} as const

/**
 * Scrolls its content inside the panel with a thin overlay scrollbar; when
 * not enabled (a phone), the page itself scrolls.
 */
export function Scrollable({
  enabled,
  children,
}: {
  enabled: boolean
  children: ReactNode
}) {
  // The scrollbar is made once the page is quiet: until then the box scrolls.
  const [viewport, setViewport] = useState<HTMLElement | null>(null)
  if (!enabled) return children
  return (
    <OverlayScrollbarsComponent
      className="lg:flex-1 lg:min-h-0"
      options={OPTIONS}
      events={{
        initialized: (scrollbars) =>
          setViewport(scrollbars.elements().viewport),
        destroyed: () => setViewport(null),
      }}
      defer
    >
      <ScrollViewportContext.Provider value={viewport}>
        {children}
      </ScrollViewportContext.Provider>
    </OverlayScrollbarsComponent>
  )
}
