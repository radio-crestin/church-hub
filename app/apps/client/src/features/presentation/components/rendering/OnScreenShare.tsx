import type { ShareOnScreen } from '../../hooks/useShareOnScreen'
import { ScreenShareView } from '../../screen-share'
import type { VideoElementConfig } from '../../types'
import { WebPageView } from '../../web-page/components/WebPageView'

interface OnScreenShareProps {
  share: ShareOnScreen
  /** A desktop projector window: the app may draw it itself. */
  nativeWindow?: boolean
  /** The screen's place, size and fit for a shared screen (a page fills it). */
  videoElement?: VideoElementConfig
}

/**
 * What a screen loads over its content and switches to with its first frame
 * (useShareOnScreen): the shared screen, or the web page.
 */
export function OnScreenShare({
  share,
  nativeWindow,
  videoElement,
}: OnScreenShareProps) {
  const { session, pageId, shown, onFirstFrame } = share
  const shared = { session, hidden: !shown, onFirstFrame, nativeWindow }
  if (pageId) return <WebPageView key={session} pageId={pageId} {...shared} />
  return (
    <ScreenShareView key={session} videoElement={videoElement} {...shared} />
  )
}
