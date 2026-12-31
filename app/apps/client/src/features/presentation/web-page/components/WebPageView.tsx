import { useEffect, useMemo, useRef } from 'react'

import {
  ScreenShareView,
  ShareStreamSourceContext,
  useShareStreamSource,
} from '../../screen-share'
import { useWebPageSurface } from '../hooks/useWebPageSurface'

interface WebPageViewProps {
  pageId: string
  /** Identifies this showing of it, so each opens its picture anew. */
  session: number | string
  /** A desktop projector window: the page itself may lie in it. */
  nativeWindow?: boolean
  /** All of it, whatever section the screens show: for who works it. */
  isWhole?: boolean
  /** Loading behind what the screen shows, until its first frame is drawn. */
  hidden?: boolean
  onFirstFrame?: () => void
}

/**
 * A web page on a screen: the page itself in the projector window that holds
 * it, its live picture on every other screen.
 */
export function WebPageView({
  pageId,
  session,
  nativeWindow = false,
  isWhole = false,
  hidden,
  onFirstFrame,
}: WebPageViewProps) {
  const boxRef = useRef<HTMLDivElement>(null)
  const isHere = useWebPageSurface(boxRef, pageId, nativeWindow)
  const source = useShareStreamSource()
  const pageSource = useMemo(
    () => source.ofWebPage?.(pageId, isWhole) ?? source,
    [source, pageId, isWhole],
  )

  useEffect(() => {
    if (isHere) onFirstFrame?.()
  }, [isHere, onFirstFrame])

  return (
    <div ref={boxRef} className="absolute inset-0" data-testid="web-page-view">
      {isHere === false && (
        <ShareStreamSourceContext value={pageSource}>
          <ScreenShareView
            session={session}
            hidden={hidden}
            onFirstFrame={onFirstFrame}
          />
        </ShareStreamSourceContext>
      )}
    </div>
  )
}
