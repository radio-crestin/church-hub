import { useLiveReturns } from '~/features/kept-pages/hooks/useLiveReturns'
import { ScreenPreview } from './ScreenPreview'
import { useScreen } from '../hooks/useScreen'
import { useScreenContent } from '../hooks/useScreenContent'
import { useScreenSize } from '../hooks/useScreenSize'
import type { PresentationState } from '../types'
import { withoutClock } from '../utils/withoutClock'

interface ScreenThumbnailProps {
  screenId: number
  /** What to draw, in place of what the screens show now. */
  state?: PresentationState
  /** Leave the screen's clock out of the picture (a phone's song page). */
  hideClock?: boolean
}

/**
 * A small live picture of what a screen shows now, in its own proportions,
 * inside a 16:9 frame: to tell screens apart at a glance.
 */
export function ScreenThumbnail(props: ScreenThumbnailProps) {
  return <ThumbnailPicture key={useLiveReturns()} {...props} />
}

function ThumbnailPicture({
  screenId,
  state,
  hideClock = false,
}: ScreenThumbnailProps) {
  const { data: ownScreen } = useScreen(screenId)
  const {
    screen,
    contentType,
    contentData,
    contentKey,
    isVisible,
    nextSlideData,
    share,
  } = useScreenContent({ screen: ownScreen, state })
  const size = useScreenSize(screen)
  const portrait = size ? size.height > size.width * (9 / 16) : false

  return (
    <div className="flex aspect-video w-full items-center justify-center overflow-hidden rounded-md bg-black">
      {screen && size && (
        <div
          className={`relative ${portrait ? 'h-full' : 'w-full'}`}
          style={{ aspectRatio: `${size.width} / ${size.height}` }}
        >
          <ScreenPreview
            screen={hideClock ? withoutClock(screen) : screen}
            screenSize={size}
            contentType={contentType}
            contentData={contentData}
            contentKey={contentKey}
            isVisible={isVisible}
            nextSlideData={nextSlideData}
            share={share}
            thumbnail
          />
        </div>
      )}
    </div>
  )
}
